from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from dotenv import load_dotenv
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
import uuid
from datetime import datetime, timezone
import json
import asyncio
from agora_token_builder import RtcTokenBuilder
from emergentintegrations.llm.chat import LlmChat, UserMessage
import secrets
import re
import socketio

# Load environment variables
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

# MongoDB connection
mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

# FastAPI app setup
app = FastAPI(
    title="Agora Video Calling App with Real-time Translation", 
    description="Advanced video calling with live captions and message translation",
    version="1.0.0"
)

# Create Socket.io server
sio = socketio.AsyncServer(
    async_mode='asgi',
    cors_allowed_origins="*",
    logger=True,
    engineio_logger=True
)

# Wrap FastAPI app with Socket.io
socket_app = socketio.ASGIApp(sio, app)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)

# Models
class TokenRequest(BaseModel):
    channelName: Optional[str] = None
    uid: int = 0
    role: int = 1

class TokenResponse(BaseModel):
    token: str
    uid: str
    channelName: str
    appId: str
    expiresAt: int

class ChatMessage(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    channelName: str
    userId: str
    userName: Optional[str] = "Anonymous"
    message: str
    originalMessage: Optional[str] = None
    translatedMessage: Optional[str] = None
    language: Optional[str] = "en"
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    messageType: str = "text"  # text, file, system

class TranslationRequest(BaseModel):
    text: str
    targetLanguage: str = "en"
    sourceLanguage: Optional[str] = None

class TranslationResponse(BaseModel):
    originalText: str
    translatedText: str
    sourceLanguage: str
    targetLanguage: str

class CaptionRequest(BaseModel):
    audioData: str  # base64 encoded audio
    channelName: str
    userId: str
    targetLanguage: str = "en"

# Socket.io event handlers
@sio.event
async def connect(sid, environ):
    """Handle client connection"""
    print(f"Client {sid} connected")
    await sio.emit('connected', {'message': 'Successfully connected to chat server'}, room=sid)

@sio.event
async def disconnect(sid):
    """Handle client disconnection"""
    print(f"Client {sid} disconnected")

@sio.event
async def join_channel(sid, channel_name):
    """Join a specific channel room"""
    await sio.enter_room(sid, channel_name)
    print(f"Client {sid} joined channel: {channel_name}")
    await sio.emit('joined_channel', {'channel': channel_name}, room=sid)

@sio.event
async def leave_channel(sid, channel_name):
    """Leave a specific channel room"""
    await sio.leave_room(sid, channel_name)
    print(f"Client {sid} left channel: {channel_name}")

@sio.event
async def send_message(sid, data):
    """Handle incoming chat messages"""
    try:
        channel_name = data.get('channelName')
        if not channel_name:
            await sio.emit('error', {'message': 'Channel name is required'}, room=sid)
            return

        # Create chat message
        chat_message = ChatMessage(
            channelName=channel_name,
            userId=data.get("userId", "anonymous"),
            userName=data.get("userName", "Anonymous"),
            message=data.get("message", ""),
            language=data.get("language", "en"),
            messageType=data.get("messageType", "text")
        )

        # Auto-translate message if needed
        if data.get("autoTranslate") and data.get("targetLanguage"):
            target_lang = data.get("targetLanguage")
            if target_lang != chat_message.language:
                chat_message.originalMessage = chat_message.message
                chat_message.translatedMessage = await translate_text(
                    chat_message.message, target_lang, chat_message.language
                )

        # Save to database
        message_dict = chat_message.dict()
        message_dict["timestamp"] = message_dict["timestamp"].isoformat()
        await db.chat_messages.insert_one(message_dict)

        # Broadcast to all clients in channel
        broadcast_data = {
            "type": "message",
            "data": chat_message.dict()
        }
        broadcast_data["data"]["timestamp"] = broadcast_data["data"]["timestamp"].isoformat()

        await sio.emit('new_message', broadcast_data, room=channel_name)
        print(f"Message broadcasted to channel {channel_name}")

    except Exception as e:
        print(f"Error handling message: {e}")
        await sio.emit('error', {'message': f'Failed to send message: {str(e)}'}, room=sid)

@sio.event
async def send_caption(sid, data):
    """Handle live caption broadcasting"""
    try:
        channel_name = data.get('channelName')
        if not channel_name:
            return

        caption_data = {
            "type": "caption",
            "channelName": channel_name,
            "userId": data.get('userId'),
            "originalText": data.get('originalText'),
            "translatedText": data.get('translatedText'),
            "language": data.get('language'),
            "timestamp": datetime.now(timezone.utc).isoformat()
        }

        await sio.emit('new_caption', caption_data, room=channel_name)
        print(f"Caption broadcasted to channel {channel_name}")

    except Exception as e:
        print(f"Error handling caption: {e}")

# WebSocket connection manager (keeping for backward compatibility)
class ConnectionManager:
    def __init__(self):
        self.active_connections: Dict[str, List] = {}
        
    async def connect(self, websocket, channel_name: str):
        await websocket.accept()
        if channel_name not in self.active_connections:
            self.active_connections[channel_name] = []
        self.active_connections[channel_name].append(websocket)
        
    def disconnect(self, websocket, channel_name: str):
        if channel_name in self.active_connections:
            if websocket in self.active_connections[channel_name]:
                self.active_connections[channel_name].remove(websocket)
            if not self.active_connections[channel_name]:
                del self.active_connections[channel_name]
    
    async def send_personal_message(self, message: str, websocket):
        await websocket.send_text(message)
        
    async def broadcast_to_channel(self, message: str, channel_name: str):
        if channel_name in self.active_connections:
            disconnected = []
            for connection in self.active_connections[channel_name]:
                try:
                    await connection.send_text(message)
                except:
                    disconnected.append(connection)
            
            # Remove disconnected connections
            for conn in disconnected:
                self.active_connections[channel_name].remove(conn)

manager = ConnectionManager()

# Initialize LLM for translation
def get_llm_chat():
    return LlmChat(
        api_key=os.environ.get('EMERGENT_LLM_KEY'),
        session_id=f"translation-{uuid.uuid4()}",
        system_message="You are a professional translator. Translate the given text accurately while preserving context and meaning. Return only the translated text without explanations."
    ).with_model("openai", "gpt-4o")

# Utility functions
def generate_channel_name() -> str:
    """Generate a unique channel name"""
    timestamp = int(datetime.now().timestamp())
    random_str = secrets.token_hex(4)
    return f"video-call-{timestamp}-{random_str}"

def validate_channel_name(channel_name: str) -> bool:
    """Validate channel name format"""
    if not channel_name or len(channel_name.strip()) == 0:
        return False
    if len(channel_name) > 64:
        return False
    if not re.match(r'^[a-zA-Z0-9_-]+$', channel_name):
        return False
    return True

async def detect_language(text: str) -> str:
    """Detect language of text using LLM"""
    try:
        llm = get_llm_chat()
        prompt = f"Detect the language of this text and return only the language code (e.g., 'en', 'es', 'fr', 'de', 'zh', 'ja'): '{text}'"
        message = UserMessage(text=prompt)
        response = await llm.send_message(message)
        return response.strip().lower()[:2]  # Return first 2 chars as language code
    except:
        return "en"  # Default to English

async def translate_text(text: str, target_lang: str, source_lang: Optional[str] = None) -> str:
    """Translate text using LLM"""
    try:
        llm = get_llm_chat()
        
        if source_lang:
            prompt = f"Translate this text from {source_lang} to {target_lang}: '{text}'"
        else:
            prompt = f"Translate this text to {target_lang}: '{text}'"
            
        message = UserMessage(text=prompt)
        response = await llm.send_message(message)
        return response.strip()
    except Exception as e:
        logging.error(f"Translation error: {e}")
        return text  # Return original text if translation fails

# API Routes
@app.get("/api/")
async def root():
    return {"message": "Agora Video Calling API with Real-time Translation"}

@app.post("/api/token/generate", response_model=TokenResponse)
async def generate_token(request: TokenRequest):
    """Generate Agora RTC token"""
    app_id = os.getenv("AGORA_APP_ID")
    app_certificate = os.getenv("AGORA_APP_CERTIFICATE")
    
    if not app_id or not app_certificate:
        # For demo purposes, use placeholder values if not set
        app_id = "demo_app_id_placeholder"
        app_certificate = "demo_certificate_placeholder"
    
    channel_name = request.channelName or generate_channel_name()
    
    if not validate_channel_name(channel_name):
        raise HTTPException(status_code=400, detail="Invalid channel name")
    
    # Token expiration (1 hour)
    expiration_time = int(datetime.now().timestamp()) + 3600
    
    try:
        if app_id == "demo_app_id_placeholder":
            # Demo token for development
            token = f"demo_token_{channel_name}_{request.uid}"
        else:
            token = RtcTokenBuilder.buildTokenWithUid(
                appId=app_id,
                appCertificate=app_certificate,
                channelName=channel_name,
                uid=request.uid,
                role=request.role,
                privilegeExpiredTs=expiration_time
            )
        
        return TokenResponse(
            token=token,
            uid=str(request.uid),
            channelName=channel_name,
            appId=app_id,
            expiresAt=expiration_time
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Token generation failed: {str(e)}")

@app.post("/api/translate", response_model=TranslationResponse)
async def translate_message(request: TranslationRequest):
    """Translate text message"""
    try:
        source_lang = request.sourceLanguage
        if not source_lang:
            source_lang = await detect_language(request.text)
        
        translated_text = await translate_text(
            request.text, 
            request.targetLanguage, 
            source_lang
        )
        
        return TranslationResponse(
            originalText=request.text,
            translatedText=translated_text,
            sourceLanguage=source_lang,
            targetLanguage=request.targetLanguage
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Translation failed: {str(e)}")

@app.post("/api/captions/translate")
async def translate_caption(request: CaptionRequest):
    """Translate live captions (placeholder for speech-to-text + translation)"""
    try:
        # In real implementation, you would:
        # 1. Decode base64 audio data
        # 2. Convert speech to text using speech recognition
        # 3. Translate the text
        # For demo, we'll simulate this
        
        # Simulated speech-to-text result
        simulated_text = "Hello, how are you today?"
        
        # Translate the text
        translated_text = await translate_text(simulated_text, request.targetLanguage)
        
        # Broadcast translated caption to channel
        caption_data = {
            "type": "caption",
            "channelName": request.channelName,
            "userId": request.userId,
            "originalText": simulated_text,
            "translatedText": translated_text,
            "language": request.targetLanguage,
            "timestamp": datetime.now(timezone.utc).isoformat()
        }
        
        await manager.broadcast_to_channel(
            json.dumps(caption_data), 
            request.channelName
        )
        
        return {"status": "success", "caption": caption_data}
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Caption translation failed: {str(e)}")

@app.get("/api/channels/{channel_name}/messages", response_model=List[ChatMessage])
async def get_channel_messages(channel_name: str, limit: int = 50):
    """Get chat messages for a channel"""
    try:
        messages = await db.chat_messages.find(
            {"channelName": channel_name}
        ).sort("timestamp", -1).limit(limit).to_list(length=None)
        
        return [ChatMessage(**msg) for msg in reversed(messages)]
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch messages: {str(e)}")

@app.websocket("/api/ws/{channel_name}")
async def websocket_endpoint(websocket: WebSocket, channel_name: str):
    """WebSocket endpoint for real-time chat"""
    await manager.connect(websocket, channel_name)
    
    try:
        while True:
            data = await websocket.receive_text()
            message_data = json.loads(data)
            
            # Create chat message
            chat_message = ChatMessage(
                channelName=channel_name,
                userId=message_data.get("userId", "anonymous"),
                userName=message_data.get("userName", "Anonymous"),
                message=message_data.get("message", ""),
                language=message_data.get("language", "en"),
                messageType=message_data.get("messageType", "text")
            )
            
            # Auto-translate message if needed
            if message_data.get("autoTranslate") and message_data.get("targetLanguage"):
                target_lang = message_data.get("targetLanguage")
                if target_lang != chat_message.language:
                    chat_message.originalMessage = chat_message.message
                    chat_message.translatedMessage = await translate_text(
                        chat_message.message, target_lang, chat_message.language
                    )
            
            # Save to database
            message_dict = chat_message.dict()
            message_dict["timestamp"] = message_dict["timestamp"].isoformat()
            await db.chat_messages.insert_one(message_dict)
            
            # Broadcast to all clients in channel
            broadcast_data = {
                "type": "message",
                "data": chat_message.dict()
            }
            broadcast_data["data"]["timestamp"] = broadcast_data["data"]["timestamp"].isoformat()
            
            await manager.broadcast_to_channel(
                json.dumps(broadcast_data), 
                channel_name
            )
            
    except WebSocketDisconnect:
        manager.disconnect(websocket, channel_name)

# Language support endpoint
@app.get("/api/languages")
async def get_supported_languages():
    """Get list of supported languages for translation"""
    return {
        "languages": [
            {"code": "en", "name": "English"},
            {"code": "es", "name": "Spanish"},
            {"code": "fr", "name": "French"},
            {"code": "de", "name": "German"},
            {"code": "it", "name": "Italian"},
            {"code": "pt", "name": "Portuguese"},
            {"code": "ru", "name": "Russian"},
            {"code": "zh", "name": "Chinese"},
            {"code": "ja", "name": "Japanese"},
            {"code": "ko", "name": "Korean"},
            {"code": "ar", "name": "Arabic"},
            {"code": "hi", "name": "Hindi"},
            {"code": "th", "name": "Thai"},
            {"code": "vi", "name": "Vietnamese"}
        ]
    }

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format='%(asctime)s - %(name)s - %(levelname)s - %(message)s'
)
logger = logging.getLogger(__name__)

@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()