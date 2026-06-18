# SocialPilot

> AI-powered social media scheduler. Schedule posts across multiple platforms with AI-assisted content generation.

## Features

- **Multi-Platform Scheduling** - Schedule posts to Instagram, Twitter, Facebook and LinkedIn
- **AI Post Composer** - Generate engaging post content using Google Gemini AI
- **Dashboard Analytics** - Track scheduled posts, published content, and account metrics
- **Social Account Management** - Connect multiple social media accounts via OAuth
- **Automated Publishing** - Schedule posts for automatic publishing
- **Image Management** - Upload and manage images with Cloudinary integration
- **Secure Authentication** - JWT-based user authentication with password encryption

## Tech Stack

**Frontend:** React 19, TypeScript, Vite, Tailwind CSS, React Router, Axios

**Backend:** Node.js, Express, MongoDB, Google Gemini AI, JWT, Cloudinary, OAuth

## Project Structure

```
client/                 # React frontend
└── src/
    ├── components/    # UI components
    ├── pages/         # Page components
    ├── context/       # Auth context
    └── api/           # API configuration

server/                 # Node.js backend
├── controllers/        # Route handlers
├── models/             # MongoDB schemas
├── routes/             # API endpoints
├── services/           # Business logic
└── config/             # Configuration
```

## Setup

### Prerequisites
- Node.js 18+
- MongoDB
- Google Gemini API key
- Social platform API credentials

### Installation

1. **Backend Setup**
```bash
cd server
npm install
cp .env.example .env
npm run server
```

2. **Frontend Setup**
```bash
cd ../client
npm install
npm run dev
```

Frontend runs on `http://localhost:5173` | Backend on `http://localhost:3000`

## Environment Variables

Create a `.env` file in the `server` directory with:

```env
PORT=3000
MONGODB_URI=your_mongodb_connection_string
JWT_SECRET=your_jwt_secret
GOOGLE_API_KEY=your_google_gemini_key
CLOUDINARY_CLOUD_NAME=your_cloudinary_name
CLOUDINARY_API_KEY=your_cloudinary_key
CLOUDINARY_API_SECRET=your_cloudinary_secret
CLIENT_URL=http://localhost:5173
```

See `server/.env.example` for all available variables.

## Available Scripts

**Backend:**
```bash
npm run server    # Start development server
npm start         # Start production server
npm run build     # Compile TypeScript
```

**Frontend:**
```bash
npm run dev       # Start development server
npm run build     # Build for production
npm run preview   # Preview production build
npm run lint      # Run ESLint
```

## 📄 License

This project is licensed under the ISC License - see the LICENSE file for details.

## 🙏 Acknowledgments

- Google Gemini for AI content generation
- Cloudinary for image hosting
- All open-source contributors
- Community feedback and support

---

**Made with ❤️ by Piyush Goyal**