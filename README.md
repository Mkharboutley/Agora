# 🎥 Advanced Video Calling App with Real-Time AI Translation

A cutting-edge video calling application built with **Next.js 15**, **FastAPI**, and **MongoDB**, featuring real-time AI-powered translation and professional video calling capabilities.

![Production Ready](https://img.shields.io/badge/Status-Production%20Ready-brightgreen)
![Next.js](https://img.shields.io/badge/Next.js-15.5.3-black)
![FastAPI](https://img.shields.io/badge/FastAPI-0.110.1-green)
![Agora](https://img.shields.io/badge/Agora%20SDK-4.24.0-blue)

## ✨ Features

### 🎥 Professional Video Calling
- **Real-time video calls** with up to 3 participants
- **Screen sharing** capabilities
- **Professional UI/UX** with modern dark theme
- **Call controls** (mute, video toggle, screen share, leave)
- **Agora SDK integration** for high-quality video streaming

### 💬 Advanced Chat System
- **Real-time messaging** during video calls
- **Message persistence** with MongoDB
- **Beautiful message bubbles** with gradient design
- **Typing indicators** and message timestamps

### 🌐 AI-Powered Translation
- **Real-time chat translation** using OpenAI GPT-4o
- **Live caption translation** with speech-to-text
- **14+ language support** (English, Spanish, French, German, Chinese, Japanese, etc.)
- **Auto-translation toggle** for seamless multilingual communication

### 🎨 Modern UI/UX
- **Glassmorphic design** with backdrop blur effects
- **Responsive layout** that works on all devices  
- **Smooth animations** and hover effects
- **Professional gradients** and modern typography
- **Shadcn/UI components** for consistency and accessibility

## 🛠 Tech Stack

### Frontend
- **Next.js 15** with App Router
- **React 19** with modern hooks
- **Tailwind CSS** for styling
- **Shadcn/UI** for components
- **Agora RTC React SDK** for video calling

### Backend
- **FastAPI** with async/await
- **MongoDB** with Motor driver
- **Agora Token Builder** for authentication
- **OpenAI GPT-4o** via Emergent LLM integration
- **Pydantic** for data validation

## 🚀 Quick Start

### Prerequisites
- Node.js 18+ and npm/yarn
- Python 3.8+ and pip
- MongoDB database
- Agora.io account and credentials

### 1. Clone the Repository
```bash
git clone https://github.com/Mkharboutley/Agora.git
cd Agora
```

### 2. Backend Setup
```bash
cd backend
pip install -r requirements.txt

# Create .env file with your credentials
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```

### 3. Frontend Setup
```bash
cd frontend
yarn install
yarn dev
```

### 4. Open Your App
- Frontend: http://localhost:3000
- Backend API: http://localhost:8001
- API Docs: http://localhost:8001/docs

## 📁 Project Structure

```
├── 🎨 frontend/                 # Next.js 15 Application
│   ├── app/                     # App Router pages
│   ├── components/              # React components
│   └── package.json             # Dependencies
│
├── ⚡ backend/                  # FastAPI Application
│   ├── server.py               # Main API server
│   ├── requirements.txt        # Python dependencies
│   └── .env                    # Environment variables
│
└── 📚 README.md                # This file
```

## 🎯 Key Features

- ✅ **Production Ready Video Calling**
- ✅ **Real-time AI Translation** 
- ✅ **Professional Modern UI**
- ✅ **Multi-language Support**
- ✅ **Responsive Design**
- ✅ **MongoDB Integration**
- ✅ **Next.js 15 Optimization**

## 🌟 Getting Started

1. **Clone this repository**
2. **Set up your Agora credentials**
3. **Install dependencies**
4. **Run the application**
5. **Start video calling with AI translation!**

---

**Built with ❤️ for seamless multilingual video communication**

🎉 **Production Ready** | 🌍 **Multilingual** | ⚡ **High Performance**
