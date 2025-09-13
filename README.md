# 🏗️ Trexo Engineering & Construction Website

A complete business website with advanced features including payment processing, user authentication, admin dashboard, and multi-language support.

## ✨ Features

- **🏠 Professional Website** - Modern, responsive design
- **💳 Payment Processing** - Credit cards, crypto (Bitcoin, Ethereum, etc.)
- **👤 User Authentication** - Sign up, login, profiles
- **📊 Admin Dashboard** - Manage tickets, transactions, users
- **🎫 Support System** - Contact forms, quote requests
- **🌍 Multi-language** - English, Spanish, French, German
- **📱 Mobile Responsive** - Works on all devices
- **🔒 Security** - Rate limiting, helmet, encryption

## 🚀 Quick Start

### Prerequisites
- Node.js 16+ 
- MongoDB (optional - uses in-memory storage by default)

### Installation
```bash
git clone https://github.com/YOUR_USERNAME/trexo-website.git
cd trexo-website
npm install
```

### Environment Setup
Create `.env` file:
```env
NODE_ENV=development
PORT=3000
JWT_SECRET=your-jwt-secret-here
SESSION_SECRET=your-session-secret-here
ADMIN_EMAIL=admin@trexo.com
ADMIN_PASSWORD=your-secure-password
COMPANY_NAME=Trexo Engineering & Construction
COMPANY_EMAIL=info@trexo.com
COMPANY_PHONE=(555) 123-4567
```

### Run Development Server
```bash
npm run dev
```

### Access Points
- **Main Website**: http://localhost:3000
- **Admin Panel**: http://localhost:3000/admin
- **User Login**: http://localhost:3000/login
- **Sign Up**: http://localhost:3000/signup

## 🏗️ Project Structure

```
trexo-website/
├── index.html          # Main website
├── login.html          # Login page  
├── signup.html         # Registration page
├── admin.html          # Admin dashboard
├── dashboard.html      # Client dashboard
├── server.js           # Backend server
├── package.json        # Dependencies
├── .env               # Environment variables
├── .gitignore         # Git ignore rules
└── uploads/           # File uploads
```

## 💳 Payment Methods Supported

- **Credit/Debit Cards** (Visa, Mastercard, Amex)
- **Cryptocurrencies**: Bitcoin, Ethereum, Litecoin, Dogecoin
- **PayPal** 
- **Bank Transfers**
- **Wire Transfers**

## 🛡️ Security Features

- **Password Hashing** (bcrypt)
- **Rate Limiting** 
- **Security Headers** (helmet)
- **Session Management**
- **Input Validation**
- **File Upload Security**

## 🌍 Supported Languages

- English (default)
- Spanish (Español)
- French (Français) 
- German (Deutsch)

## 📋 Admin Features

- View all transactions
- Manage support tickets
- User management
- Payment analytics
- Real-time dashboard

## 🔧 Production Deployment

1. Set `NODE_ENV=production`
2. Configure MongoDB
3. Set up email service (Gmail, SendGrid, etc.)
4. Deploy to hosting service
5. Configure SSL certificate

## 📧 Contact

- **Email**: info@trexoengineeringconstruction.com
- **Phone**: (555) 123-4567
- **Website**: www.trexoengineeringconstruction.com

## 📄 License

MIT License - see LICENSE file for details.