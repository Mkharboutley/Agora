import requests
import json
import sys
import asyncio
import websockets
from datetime import datetime
import time

class AgoraVideoCallAPITester:
    def __init__(self, base_url="https://agora-connect-1.preview.emergentagent.com"):
        self.base_url = base_url
        self.tests_run = 0
        self.tests_passed = 0
        self.test_results = []

    def log_test(self, name, success, details=""):
        """Log test result"""
        self.tests_run += 1
        if success:
            self.tests_passed += 1
            print(f"✅ {name} - PASSED")
        else:
            print(f"❌ {name} - FAILED: {details}")
        
        self.test_results.append({
            "name": name,
            "success": success,
            "details": details
        })

    def test_root_endpoint(self):
        """Test root API endpoint"""
        try:
            response = requests.get(f"{self.base_url}/api/", timeout=10)
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            if success:
                data = response.json()
                details += f", Message: {data.get('message', 'No message')}"
            self.log_test("Root API Endpoint", success, details)
            return success
        except Exception as e:
            self.log_test("Root API Endpoint", False, str(e))
            return False

    def test_token_generation(self):
        """Test Agora token generation endpoint"""
        try:
            # Test with default parameters
            payload = {
                "channelName": "test-channel-123",
                "uid": 12345,
                "role": 1
            }
            response = requests.post(
                f"{self.base_url}/api/token/generate", 
                json=payload,
                timeout=10
            )
            
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            
            if success:
                data = response.json()
                required_fields = ["token", "uid", "channelName", "appId", "expiresAt"]
                missing_fields = [field for field in required_fields if field not in data]
                if missing_fields:
                    success = False
                    details += f", Missing fields: {missing_fields}"
                else:
                    details += f", Token generated for channel: {data['channelName']}"
            
            self.log_test("Token Generation", success, details)
            return success, response.json() if success else {}
            
        except Exception as e:
            self.log_test("Token Generation", False, str(e))
            return False, {}

    def test_token_generation_invalid_channel(self):
        """Test token generation with invalid channel name"""
        try:
            payload = {
                "channelName": "invalid channel name with spaces!@#",
                "uid": 12345,
                "role": 1
            }
            response = requests.post(
                f"{self.base_url}/api/token/generate", 
                json=payload,
                timeout=10
            )
            
            # Should return 400 for invalid channel name
            success = response.status_code == 400
            details = f"Status: {response.status_code}"
            
            self.log_test("Token Generation - Invalid Channel", success, details)
            return success
            
        except Exception as e:
            self.log_test("Token Generation - Invalid Channel", False, str(e))
            return False

    def test_translation_endpoint(self):
        """Test text translation endpoint"""
        try:
            # Test English to Spanish translation
            payload = {
                "text": "Hello, how are you today?",
                "targetLanguage": "es",
                "sourceLanguage": "en"
            }
            response = requests.post(
                f"{self.base_url}/api/translate", 
                json=payload,
                timeout=15  # Translation might take longer
            )
            
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            
            if success:
                data = response.json()
                required_fields = ["originalText", "translatedText", "sourceLanguage", "targetLanguage"]
                missing_fields = [field for field in required_fields if field not in data]
                if missing_fields:
                    success = False
                    details += f", Missing fields: {missing_fields}"
                else:
                    details += f", Translated: '{data['originalText']}' -> '{data['translatedText']}'"
            
            self.log_test("Text Translation", success, details)
            return success
            
        except Exception as e:
            self.log_test("Text Translation", False, str(e))
            return False

    def test_translation_auto_detect(self):
        """Test translation with auto language detection"""
        try:
            payload = {
                "text": "Bonjour, comment allez-vous?",
                "targetLanguage": "en"
                # No sourceLanguage - should auto-detect French
            }
            response = requests.post(
                f"{self.base_url}/api/translate", 
                json=payload,
                timeout=15
            )
            
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            
            if success:
                data = response.json()
                details += f", Auto-detected: {data.get('sourceLanguage', 'Unknown')}"
                details += f", Translation: '{data.get('translatedText', 'None')}'"
            
            self.log_test("Translation - Auto Detect", success, details)
            return success
            
        except Exception as e:
            self.log_test("Translation - Auto Detect", False, str(e))
            return False

    def test_supported_languages(self):
        """Test supported languages endpoint"""
        try:
            response = requests.get(f"{self.base_url}/api/languages", timeout=10)
            
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            
            if success:
                data = response.json()
                if "languages" in data and isinstance(data["languages"], list):
                    lang_count = len(data["languages"])
                    details += f", Found {lang_count} supported languages"
                    # Check if common languages are present
                    lang_codes = [lang.get("code") for lang in data["languages"]]
                    common_langs = ["en", "es", "fr", "de", "zh"]
                    missing_common = [lang for lang in common_langs if lang not in lang_codes]
                    if missing_common:
                        details += f", Missing common languages: {missing_common}"
                else:
                    success = False
                    details += ", Invalid response format"
            
            self.log_test("Supported Languages", success, details)
            return success
            
        except Exception as e:
            self.log_test("Supported Languages", False, str(e))
            return False

    def test_caption_translation(self):
        """Test caption translation endpoint"""
        try:
            payload = {
                "audioData": "fake_base64_audio_data",
                "channelName": "test-channel-captions",
                "userId": "test-user-123",
                "targetLanguage": "es"
            }
            response = requests.post(
                f"{self.base_url}/api/captions/translate", 
                json=payload,
                timeout=15
            )
            
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            
            if success:
                data = response.json()
                if "status" in data and data["status"] == "success":
                    details += ", Caption translation successful"
                else:
                    success = False
                    details += ", Unexpected response format"
            
            self.log_test("Caption Translation", success, details)
            return success
            
        except Exception as e:
            self.log_test("Caption Translation", False, str(e))
            return False

    def test_get_channel_messages(self):
        """Test getting channel messages"""
        try:
            channel_name = "test-channel-messages"
            response = requests.get(
                f"{self.base_url}/api/channels/{channel_name}/messages",
                timeout=10
            )
            
            success = response.status_code == 200
            details = f"Status: {response.status_code}"
            
            if success:
                data = response.json()
                if isinstance(data, list):
                    details += f", Found {len(data)} messages"
                else:
                    success = False
                    details += ", Expected list response"
            
            self.log_test("Get Channel Messages", success, details)
            return success
            
        except Exception as e:
            self.log_test("Get Channel Messages", False, str(e))
            return False

    async def test_websocket_connection(self):
        """Test WebSocket connection for real-time chat"""
        try:
            # Convert HTTP URL to WebSocket URL
            ws_url = self.base_url.replace("https://", "wss://").replace("http://", "ws://")
            ws_url += "/api/ws/test-channel-ws"
            
            print(f"🔍 Testing WebSocket connection to: {ws_url}")
            
            async with websockets.connect(ws_url, timeout=10) as websocket:
                # Send a test message
                test_message = {
                    "userId": "test-user-ws",
                    "userName": "Test User",
                    "message": "Hello WebSocket!",
                    "language": "en",
                    "messageType": "text"
                }
                
                await websocket.send(json.dumps(test_message))
                
                # Try to receive a response
                try:
                    response = await asyncio.wait_for(websocket.recv(), timeout=5.0)
                    response_data = json.loads(response)
                    
                    success = "type" in response_data and response_data["type"] == "message"
                    details = f"WebSocket connected and message broadcasted successfully"
                    
                except asyncio.TimeoutError:
                    success = True  # Connection worked, just no immediate response
                    details = "WebSocket connected successfully (no immediate response)"
                
            self.log_test("WebSocket Connection", success, details)
            return success
            
        except Exception as e:
            self.log_test("WebSocket Connection", False, str(e))
            return False

    def run_websocket_test(self):
        """Run WebSocket test in sync context"""
        try:
            loop = asyncio.new_event_loop()
            asyncio.set_event_loop(loop)
            return loop.run_until_complete(self.test_websocket_connection())
        except Exception as e:
            self.log_test("WebSocket Connection", False, str(e))
            return False
        finally:
            loop.close()

    def run_all_tests(self):
        """Run all API tests"""
        print("🚀 Starting Agora Video Call API Tests...")
        print(f"📍 Testing against: {self.base_url}")
        print("=" * 60)
        
        # Test basic connectivity first
        if not self.test_root_endpoint():
            print("❌ Root endpoint failed - stopping tests")
            return False
        
        # Test token generation
        self.test_token_generation()
        self.test_token_generation_invalid_channel()
        
        # Test translation features
        self.test_translation_endpoint()
        self.test_translation_auto_detect()
        self.test_supported_languages()
        
        # Test caption translation
        self.test_caption_translation()
        
        # Test message retrieval
        self.test_get_channel_messages()
        
        # Test WebSocket connection
        self.run_websocket_test()
        
        # Print summary
        print("\n" + "=" * 60)
        print(f"📊 Test Summary: {self.tests_passed}/{self.tests_run} tests passed")
        
        if self.tests_passed == self.tests_run:
            print("🎉 All tests passed!")
            return True
        else:
            print("⚠️  Some tests failed. Check details above.")
            failed_tests = [test for test in self.test_results if not test["success"]]
            print("\n❌ Failed Tests:")
            for test in failed_tests:
                print(f"  - {test['name']}: {test['details']}")
            return False

def main():
    tester = AgoraVideoCallAPITester()
    success = tester.run_all_tests()
    return 0 if success else 1

if __name__ == "__main__":
    sys.exit(main())