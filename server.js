// ===================================================================
// TREXO ENGINEERING & CONSTRUCTION - COMPLETE BACKEND SERVER
// ===================================================================

const path = require('path');
const fs = require('fs');
require('dotenv').config();
const express = require('express');
const bcrypt = require('bcrypt');
const helmet = require('helmet');
const morgan = require('morgan');
const session = require('express-session');
const rateLimit = require('express-rate-limit');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const multer = require('multer');
const compression = require('compression');

console.log('🏗️ Starting Trexo Engineering Server...');

const app = express();
const PORT = process.env.PORT || 3000;

// Test if basic dependencies work
try {
    console.log('✅ Express loaded successfully');
    console.log('✅ All dependencies imported successfully');
} catch (error) {
    console.error('❌ Error loading basic dependencies:', error);
    process.exit(1);
}

// Database setup (optional MongoDB)
let mongoReady = false;
try {
    const mongoose = require('mongoose');
    if (process.env.MONGODB_URI) {
        mongoose.connect(process.env.MONGODB_URI)
            .then(() => {
                mongoReady = true;
                console.log('✅ MongoDB connected successfully');
            })
            .catch(err => {
                console.log('⚠️ MongoDB connection failed, using in-memory storage:', err.message);
            });
    } else {
        console.log('⚠️ No MONGODB_URI configured, using in-memory storage');
    }
} catch (error) {
    console.log('ℹ️ MongoDB not available, using in-memory storage');
}

// Create uploads directory
const uploadPath = process.env.UPLOAD_PATH || './uploads';
if (!fs.existsSync(uploadPath)) {
    fs.mkdirSync(uploadPath, { recursive: true });
    console.log('✅ Created uploads directory');
}

// Initialize storage arrays
let transactions = [];
let supportTickets = [];
let users = [];
let adminUsers = [];

// ===================================================================
// MIDDLEWARE CONFIGURATION
// ===================================================================

// Production optimizations
if (process.env.NODE_ENV === 'production') {
    app.use(compression());
    app.set('trust proxy', 1);
    app.use(helmet({
        contentSecurityPolicy: {
            directives: {
                defaultSrc: ["'self'"],
                styleSrc: ["'self'", "'unsafe-inline'", "https://cdnjs.cloudflare.com"],
                scriptSrc: ["'self'", "https://cdnjs.cloudflare.com"],
                imgSrc: ["'self'", "data:", "https:"],
                fontSrc: ["'self'", "https://cdnjs.cloudflare.com"]
            }
        }
    }));
} else {
    app.use(helmet());
}

// Logging
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

// Session configuration
app.use(session({
    secret: process.env.SESSION_SECRET || 'default-secret-key',
    resave: false,
    saveUninitialized: false,
    cookie: { 
        secure: process.env.NODE_ENV === 'production',
        httpOnly: true,
        sameSite: process.env.NODE_ENV === 'production' ? 'lax' : 'lax',
        maxAge: 24 * 60 * 60 * 1000 // 24 hours
    }
}));

// Rate limiting
const limiter = rateLimit({
    windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS) || 60 * 1000,
    max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS) || 100,
    standardHeaders: true,
    legacyHeaders: false,
    message: 'Too many requests from this IP, please try again later.'
});
app.use(limiter);

// CORS configuration
const corsOrigins = process.env.CORS_ORIGINS ? 
    process.env.CORS_ORIGINS.split(',') : 
    ['http://localhost:3000', 'http://127.0.0.1:3000'];
    
app.use(cors({
    origin: corsOrigins,
    optionsSuccessStatus: 200,
    credentials: true
}));

app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true }));

// ===================================================================
// EMAIL AND FILE UPLOAD CONFIGURATION
// ===================================================================

// Email transporter
const emailTransporter = nodemailer.createTransporter({
    host: process.env.EMAIL_HOST || 'smtp.gmail.com',
    port: process.env.EMAIL_PORT || 587,
    secure: false,
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS
    }
});

// File upload configuration
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadPath);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, file.fieldname + '-' + uniqueSuffix + path.extname(file.originalname));
    }
});

const upload = multer({ 
    storage: storage,
    limits: {
        fileSize: parseInt(process.env.MAX_FILE_SIZE) || 5 * 1024 * 1024 // 5MB default
    },
    fileFilter: (req, file, cb) => {
        const allowedTypes = /jpeg|jpg|png|gif|pdf|doc|docx/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        
        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('Only images and documents are allowed'));
        }
    }
});

// ===================================================================
// UTILITY FUNCTIONS
// ===================================================================

// Initialize admin user
const initializeAdmin = async () => {
    try {
        const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS) || 12;
        const hashedPassword = await bcrypt.hash(process.env.ADMIN_PASSWORD || 'admin123', saltRounds);
        
        adminUsers = [
            {
                id: 1,
                username: 'admin',
                email: process.env.ADMIN_EMAIL || 'admin@trexo.com',
                password: hashedPassword,
                role: 'admin',
                name: 'System Administrator'
            }
        ];
        
        console.log('✅ Admin user initialized');
        console.log(`📧 Admin email: ${process.env.ADMIN_EMAIL || 'admin@trexo.com'}`);
    } catch (error) {
        console.error('❌ Error initializing admin:', error);
    }
};

// Email sending function
const sendEmail = async (to, subject, text, html) => {
    try {
        if (!process.env.EMAIL_USER) {
            console.log('📧 Email not configured, would send:', { to, subject });
            return true;
        }
        
        const mailOptions = {
            from: `"${process.env.COMPANY_NAME || 'Trexo Engineering'}" <${process.env.EMAIL_USER}>`,
            to,
            subject,
            text,
            html
        };
        
        await emailTransporter.sendMail(mailOptions);
        console.log('📧 Email sent successfully to:', to);
        return true;
    } catch (error) {
        console.error('❌ Error sending email:', error.message);
        return false;
    }
};

// Authentication middleware
const requireAuth = (req, res, next) => {
    if (req.session && req.session.userId) {
        return next();
    } else {
        return res.status(401).json({ error: 'Authentication required' });
    }
};

const requireAdmin = (req, res, next) => {
    if (req.session && req.session.userId && req.session.role === 'admin') {
        return next();
    } else {
        return res.status(403).json({ error: 'Admin access required' });
    }
};

// JWT token generation
const generateToken = (userId, role) => {
    return jwt.sign(
        { userId, role },
        process.env.JWT_SECRET || 'default-jwt-secret',
        { expiresIn: '24h' }
    );
};

// Initialize admin on startup
initializeAdmin();

// ===================================================================
// AUTHENTICATION ROUTES
// ===================================================================

// Admin login
app.post('/api/admin/login', async (req, res) => {
    try {
        const { username, password } = req.body;
        
        if (!username || !password) {
            return res.status(400).json({ error: 'Username and password required' });
        }
        
        const admin = adminUsers.find(u => u.username === username || u.email === username);
        if (!admin) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const isValid = await bcrypt.compare(password, admin.password);
        if (!isValid) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        req.session.userId = admin.id;
        req.session.role = admin.role;
        req.session.name = admin.name;
        req.session.email = admin.email;
        
        console.log('👤 Admin logged in:', admin.email);
        
        res.json({ 
            success: true, 
            message: 'Login successful',
            admin: { id: admin.id, name: admin.name, role: admin.role }
        });
    } catch (error) {
        console.error('❌ Admin login error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
});

// Client login
app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;
        
        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password required' });
        }
        
        // Check if it's admin login
        const admin = adminUsers.find(u => u.email === email);
        if (admin) {
            const isValid = await bcrypt.compare(password, admin.password);
            if (isValid) {
                req.session.userId = admin.id;
                req.session.role = 'admin';
                req.session.name = admin.name;
                req.session.email = admin.email;
                
                return res.json({
                    success: true,
                    user: { id: admin.id, name: admin.name, email: admin.email, role: 'admin' }
                });
            }
        }
        
        // Check client login
        const user = users.find(u => u.email === email);
        if (!user) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        const isValid = await bcrypt.compare(password, user.password);
        if (!isValid) {
            return res.status(401).json({ error: 'Invalid credentials' });
        }
        
        req.session.userId = user.id;
        req.session.role = 'client';
        req.session.name = user.name;
        req.session.email = user.email;
        
        res.json({
            success: true,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        console.error('❌ Login error:', error);
        res.status(500).json({ error: 'Login failed' });
    }
});

// Client registration
app.post('/api/auth/register', async (req, res) => {
    try {
        const { 
            firstName, 
            lastName, 
            email, 
            password, 
            confirmPassword, 
            phone, 
            company, 
            projectType,
            hearAboutUs 
        } = req.body;
        
        // Validation
        if (!firstName || !lastName || !email || !password) {
            return res.status(400).json({ 
                error: 'First name, last name, email, and password are required' 
            });
        }
        
        if (password !== confirmPassword) {
            return res.status(400).json({ 
                error: 'Passwords do not match' 
            });
        }
        
        if (password.length < 6) {
            return res.status(400).json({ 
                error: 'Password must be at least 6 characters long' 
            });
        }
        
        // Email validation
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(email)) {
            return res.status(400).json({ 
                error: 'Please enter a valid email address' 
            });
        }
        
        // Check if user already exists
        const existingUser = users.find(u => u.email.toLowerCase() === email.toLowerCase());
        const existingAdmin = adminUsers.find(u => u.email.toLowerCase() === email.toLowerCase());
        
        if (existingUser || existingAdmin) {
            return res.status(409).json({ 
                error: 'An account with this email already exists' 
            });
        }
        
        // Hash password
        const saltRounds = parseInt(process.env.BCRYPT_SALT_ROUNDS) || 12;
        const hashedPassword = await bcrypt.hash(password, saltRounds);
        
        // Create new user
        const newUser = {
            id: Date.now(),
            firstName,
            lastName,
            name: `${firstName} ${lastName}`,
            email: email.toLowerCase(),
            password: hashedPassword,
            phone: phone || '',
            company: company || '',
            projectType: projectType || '',
            hearAboutUs: hearAboutUs || '',
            role: 'client',
            status: 'active',
            createdAt: new Date().toISOString(),
            lastLogin: null,
            emailVerified: false,
            verificationToken: Math.random().toString(36).substr(2, 15)
        };
        
        users.push(newUser);
        
        // Send welcome email
        const welcomeEmailHtml = `
            <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
                <div style="background: linear-gradient(135deg, #2c5aa0, #f39c12); color: white; padding: 20px; text-align: center; border-radius: 10px 10px 0 0;">
                    <h2 style="margin: 0;">🎉 Welcome to ${process.env.COMPANY_NAME || 'Trexo Engineering'}!</h2>
                    <p style="margin: 10px 0 0 0;">Your account has been created successfully</p>
                </div>
                
                <div style="padding: 20px; border: 1px solid #ddd; border-top: none; border-radius: 0 0 10px 10px;">
                    <p>Dear <strong>${firstName} ${lastName}</strong>,</p>
                    
                    <p>Thank you for joining ${process.env.COMPANY_NAME || 'Trexo Engineering & Construction'}!</p>
                    
                    <div style="background: #f8f9fa; padding: 15px; border-left: 4px solid #2c5aa0; margin: 20px 0;">
                        <h3 style="margin: 0 0 10px 0; color: #2c5aa0;">Account Details:</h3>
                        <p style="margin: 5px 0;"><strong>Name:</strong> ${firstName} ${lastName}</p>
                        <p style="margin: 5px 0;"><strong>Email:</strong> ${email}</p>
                        <p style="margin: 5px 0;"><strong>Account ID:</strong> #${newUser.id}</p>
                    </div>
                    
                    <div style="text-align: center; margin: 30px 0;">
                        <a href="http://localhost:${PORT}/login" 
                           style="background: #2c5aa0; color: white; padding: 15px 30px; text-decoration: none; border-radius: 5px; font-weight: bold;">
                           🔐 Login to Your Account
                        </a>
                    </div>
                    
                    <p>Best regards,<br>
                    <strong>The ${process.env.COMPANY_NAME || 'Trexo Engineering'} Team</strong></p>
                </div>
            </div>
        `;
        
        await sendEmail(
            email,
            `Welcome to ${process.env.COMPANY_NAME || 'Trexo Engineering'} - Account Created!`,
            `Welcome ${firstName}! Your account has been created successfully.`,
            welcomeEmailHtml
        );
        
        console.log('👤 New user registered:', newUser.email);
        
        res.status(201).json({
            success: true,
            message: 'Account created successfully! Please check your email for welcome information.',
            user: {
                id: newUser.id,
                name: newUser.name,
                email: newUser.email,
                role: newUser.role
            },
            redirectTo: '/login'
        });
        
    } catch (error) {
        console.error('❌ Registration error:', error);
        res.status(500).json({ 
            error: 'Registration failed. Please try again.',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// Check email availability
app.post('/api/auth/check-email', (req, res) => {
    try {
        const { email } = req.body;
        
        if (!email) {
            return res.status(400).json({ error: 'Email is required' });
        }
        
        const existingUser = users.find(u => u.email.toLowerCase() === email.toLowerCase());
        const existingAdmin = adminUsers.find(u => u.email.toLowerCase() === email.toLowerCase());
        
        const isAvailable = !existingUser && !existingAdmin;
        
        res.json({
            available: isAvailable,
            message: isAvailable ? 'Email is available' : 'Email is already registered'
        });
    } catch (error) {
        console.error('❌ Email check error:', error);
        res.status(500).json({ error: 'Failed to check email availability' });
    }
});

// Logout
app.post('/api/auth/logout', (req, res) => {
    req.session.destroy((err) => {
        if (err) {
            return res.status(500).json({ error: 'Logout failed' });
        }
        res.clearCookie('connect.sid');
        res.json({ success: true, message: 'Logged out successfully' });
    });
});

// Check session
app.get('/api/auth/check-session', (req, res) => {
    if (req.session && req.session.userId) {
        const isAdmin = req.session.role === 'admin';
        const user = isAdmin ? 
            adminUsers.find(u => u.id === req.session.userId) :
            users.find(u => u.id === req.session.userId);
            
        if (user) {
            res.json({
                authenticated: true,
                user: {
                    id: user.id,
                    name: user.name || req.session.name,
                    email: user.email,
                    role: req.session.role
                }
            });
        } else {
            res.status(401).json({ authenticated: false });
        }
    } else {
        res.status(401).json({ authenticated: false });
    }
});

// ===================================================================
// PAYMENT PROCESSING
// ===================================================================

// Helper functions for payment processing
function getCardType(cardNumber) {
    const firstDigit = cardNumber.charAt(0);
    const firstTwo = cardNumber.substr(0, 2);
    
    if (firstDigit === '4') return 'Visa';
    if (firstTwo >= '51' && firstTwo <= '55') return 'Mastercard';
    if (firstTwo === '34' || firstTwo === '37') return 'American Express';
    if (firstTwo === '60' || firstTwo === '65') return 'Discover';
    return 'Unknown';
}

function isCryptoPayment(method) {
    return ['bitcoin', 'ethereum', 'litecoin', 'dogecoin', 'cardano', 'solana'].includes(method);
}

function calculateProcessingFee(method, amount) {
    const fees = {
        'card': amount * 0.029,
        'credit-card': amount * 0.029,
        'debit-card': amount * 0.025,
        'bitcoin': amount * 0.005,
        'ethereum': amount * 0.01,
        'litecoin': amount * 0.005,
        'dogecoin': amount * 0.005,
        'cardano': amount * 0.005,
        'solana': amount * 0.005,
    };
    
    return Math.round((fees[method] || 0) * 100) / 100;
}

function calculateCryptoFee(cryptoType) {
    const networkFees = {
        bitcoin: 0.0001,
        ethereum: 0.001,
        litecoin: 0.001,
        dogecoin: 1.0,
        cardano: 0.17,
        solana: 0.00025
    };
    
    return networkFees[cryptoType] || 0;
}

function getProcessingTime(method) {
    const times = {
        'card': 2000 + Math.random() * 3000,
        'credit-card': 2000 + Math.random() * 3000,
        'debit-card': 1000 + Math.random() * 2000,
        'bitcoin': 10000 + Math.random() * 20000,
        'ethereum': 5000 + Math.random() * 10000,
        'litecoin': 3000 + Math.random() * 7000,
        'dogecoin': 1000 + Math.random() * 4000,
        'cardano': 2000 + Math.random() * 5000,
        'solana': 1000 + Math.random() * 2000,
    };
    
    return times[method] || 3000;
}

function getSuccessRate(method) {
    const rates = {
        'card': 0.85,
        'credit-card': 0.85,
        'debit-card': 0.90,
        'bitcoin': 0.95,
        'ethereum': 0.93,
        'litecoin': 0.95,
        'dogecoin': 0.97,
        'cardano': 0.95,
        'solana': 0.95
    };
    
    return rates[method] || 0.85;
}

function generateConfirmationCode(method) {
    const prefix = isCryptoPayment(method) ? 'CRYPTO' : 
                  method.includes('card') ? 'CARD' : 'PAY';
    
    return prefix + '_' + Math.random().toString(36).substr(2, 8).toUpperCase();
}

function generateCryptoTxHash(cryptoType) {
    const prefixes = {
        bitcoin: '1',
        ethereum: '0x',
        litecoin: 'L',
        dogecoin: 'D',
        cardano: 'addr1',
        solana: ''
    };
    
    const prefix = prefixes[cryptoType] || '';
    const hash = Math.random().toString(36).substr(2, 15) + Math.random().toString(36).substr(2, 15);
    
    return prefix + hash;
}

function getFailureReason(method) {
    const reasons = {
        'card': ['Insufficient funds', 'Card declined by issuer', 'Invalid card details'],
        'crypto': ['Network congestion', 'Insufficient gas fees', 'Invalid wallet address'],
        'default': ['Payment processing error']
    };
    
    let categoryReasons;
    if (isCryptoPayment(method)) {
        categoryReasons = reasons.crypto;
    } else if (method.includes('card')) {
        categoryReasons = reasons.card;
    } else {
        categoryReasons = reasons.default;
    }
    
    return categoryReasons[Math.floor(Math.random() * categoryReasons.length)];
}

function formatProcessingTime(ms) {
    const seconds = Math.round(ms / 1000);
    return seconds < 60 ? `${seconds} seconds` : `${Math.round(seconds / 60)} minutes`;
}

// Payment processing endpoint
app.post('/api/payment', async (req, res) => {
    try {
        const { 
            amount, 
            description, 
            paymentMethod, 
            customerInfo,
            cardNumber,
            expiryDate,
            cvv,
            cardName,
            walletAddress,
            cryptoTxHash
        } = req.body;
        
        // Validate required fields
        if (!amount || !paymentMethod || !customerInfo || !customerInfo.email) {
            return res.status(400).json({ 
                error: 'Amount, payment method, and customer email are required' 
            });
        }
        
        const paymentAmount = parseFloat(amount);
        if (isNaN(paymentAmount) || paymentAmount <= 0) {
            return res.status(400).json({ error: 'Invalid payment amount' });
        }
        
        // Validate payment method requirements
        let paymentDetails = {};
        
        if (['card', 'credit-card', 'debit-card'].includes(paymentMethod)) {
            if (!cardNumber || !expiryDate || !cvv || !cardName) {
                return res.status(400).json({ 
                    error: 'Card details are required for card payments' 
                });
            }
            
            paymentDetails = {
                cardLast4: cardNumber.slice(-4),
                cardType: getCardType(cardNumber),
                expiryDate: expiryDate,
                cardHolderName: cardName
            };
        } else if (isCryptoPayment(paymentMethod)) {
            if (!walletAddress) {
                return res.status(400).json({ 
                    error: 'Wallet address is required for crypto payments' 
                });
            }
            
            const cryptoRates = {
                bitcoin: 0.000024,
                ethereum: 0.0004,
                litecoin: 0.0135,
                dogecoin: 12.5,
                cardano: 2.0,
                solana: 0.01
            };
            
            const cryptoAmount = (paymentAmount * cryptoRates[paymentMethod]).toFixed(8);
            
            paymentDetails = {
                cryptoType: paymentMethod.toUpperCase(),
                cryptoAmount: cryptoAmount,
                walletAddress: walletAddress,
                exchangeRate: cryptoRates[paymentMethod],
                networkFee: calculateCryptoFee(paymentMethod),
                transactionHash: cryptoTxHash || null
            };
        }
        
        // Create transaction record
        const transaction = {
            id: 'TXN_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9),
            amount: paymentAmount,
            description: description || 'Construction Service Payment',
            paymentMethod,
            customerInfo: {
                name: customerInfo.name || `${customerInfo.firstName} ${customerInfo.lastName}`,
                email: customerInfo.email,
                phone: customerInfo.phone || 'Not provided',
                company: customerInfo.company || 'Individual'
            },
            paymentDetails,
            status: 'processing',
            timestamp: new Date().toISOString(),
            processingFee: calculateProcessingFee(paymentMethod, paymentAmount),
            netAmount: paymentAmount - calculateProcessingFee(paymentMethod, paymentAmount)
        };
        
        transactions.push(transaction);
        
        // Simulate payment processing
        const processingTime = getProcessingTime(paymentMethod);
        
        setTimeout(async () => {
            const transactionIndex = transactions.findIndex(t => t.id === transaction.id);
            if (transactionIndex !== -1) {
                const successRate = getSuccessRate(paymentMethod);
                const isSuccess = Math.random() < successRate;
                
                transactions[transactionIndex].status = isSuccess ? 'completed' : 'failed';
                transactions[transactionIndex].processedAt = new Date().toISOString();
                
                if (isSuccess) {
                    transactions[transactionIndex].confirmationCode = generateConfirmationCode(paymentMethod);
                    
                    if (isCryptoPayment(paymentMethod) && !cryptoTxHash) {
                        transactions[transactionIndex].paymentDetails.transactionHash = generateCryptoTxHash(paymentMethod);
                    }
                    
                    console.log(`✅ ${paymentMethod.toUpperCase()} payment completed:`, transaction.id);
                } else {
                    transactions[transactionIndex].failureReason = getFailureReason(paymentMethod);
                    console.log(`❌ ${paymentMethod.toUpperCase()} payment failed:`, transaction.id);
                }
            }
        }, processingTime);
        
        console.log(`💳 New ${paymentMethod.toUpperCase()} payment transaction created:`, transaction.id);
        res.json({ 
            success: true, 
            message: `${paymentMethod.toUpperCase()} payment is being processed.`, 
            transactionId: transaction.id,
            estimatedProcessingTime: formatProcessingTime(processingTime),
            paymentDetails: isCryptoPayment(paymentMethod) ? {
                cryptoAmount: paymentDetails.cryptoAmount,
                cryptoType: paymentDetails.cryptoType,
                networkFee: paymentDetails.networkFee
            } : null
        });
        
    } catch (error) {
        console.error('❌ Payment processing error:', error);
        res.status(500).json({ 
            error: 'Payment processing failed. Please try again.',
            details: process.env.NODE_ENV === 'development' ? error.message : undefined
        });
    }
});

// Get payment status
app.get('/api/payment/:transactionId', (req, res) => {
    try {
        const transaction = transactions.find(t => t.id === req.params.transactionId);
        
        if (!transaction) {
            return res.status(404).json({ error: 'Transaction not found' });
        }
        
        res.json({
            success: true,
            transaction: {
                id: transaction.id,
                amount: transaction.amount,
                paymentMethod: transaction.paymentMethod,
                status: transaction.status,
                timestamp: transaction.timestamp,
                processedAt: transaction.processedAt,
                confirmationCode: transaction.confirmationCode,
                failureReason: transaction.failureReason
            }
        });
    } catch (error) {
        console.error('❌ Payment status error:', error);
        res.status(500).json({ error: 'Failed to get payment status' });
    }
});

// Get supported payment methods
app.get('/api/payment-methods', (req, res) => {
    const paymentMethods = [
        {
            id: 'card',
            name: 'Credit/Debit Card',
            icon: 'fas fa-credit-card',
            fee: '2.9%',
            processingTime: '2-5 seconds',
            currencies: ['USD']
        },
        {
            id: 'bitcoin',
            name: 'Bitcoin',
            icon: 'fab fa-bitcoin',
            fee: '0.5%',
            processingTime: '10-30 seconds',
            currencies: ['BTC']
        },
        {
            id: 'ethereum',
            name: 'Ethereum',
            icon: 'fab fa-ethereum',
            fee: '1.0%',
            processingTime: '5-15 seconds',
            currencies: ['ETH']
        },
        {
            id: 'litecoin',
            name: 'Litecoin',
            icon: 'fas fa-coins',
            fee: '0.5%',
            processingTime: '3-10 seconds',
            currencies: ['LTC']
        },
        {
            id: 'dogecoin',
            name: 'Dogecoin',
            icon: 'fas fa-dog',
            fee: '0.5%',
            processingTime: '1-5 seconds',
            currencies: ['DOGE']
        }
    ];
    
    res.json({ paymentMethods });
});

// ===================================================================
// CONTACT AND SUPPORT ROUTES
// ===================================================================

// Contact form submission
app.post('/api/contact', upload.single('attachment'), async (req, res) => {
    try {
        const { name, email, phone, company, projectType, budget, message } = req.body;
        
        if (!name || !email || !message) {
            return res.status(400).json({ 
                error: 'Name, email, and message are required' 
            });
        }
        
        const ticket = {
            id: Date.now(),
            type: 'contact',
            name,
            email,
            phone: phone || 'Not provided',
            company: company || 'Not provided',
            projectType: projectType || 'General Inquiry',
            budget: budget || 'Not specified',
            message,
            status: 'new',
            timestamp: new Date().toISOString(),
            attachment: req.file ? req.file.filename : null
        };
        
        supportTickets.push(ticket);
        
        // Send confirmation email
        const emailHtml = `
            <h2>Thank you for contacting ${process.env.COMPANY_NAME || 'Trexo Engineering'}!</h2>
            <p>Dear ${name},</p>
            <p>We have received your inquiry and will get back to you within 24 hours.</p>
            <p><strong>Your ticket ID:</strong> ${ticket.id}</p>
        `;
        
        await sendEmail(email, 'Thank you for your inquiry', '', emailHtml);
        
        console.log('📩 New contact form submission:', ticket.id);
        res.json({ 
            success: true, 
            message: 'Your inquiry has been received! We will contact you soon.', 
            ticketId: ticket.id 
        });
    } catch (error) {
        console.error('❌ Contact form error:', error);
        res.status(500).json({ error: 'Failed to submit inquiry' });
    }
});

// Quote request submission
app.post('/api/quote', upload.array('documents', 5), async (req, res) => {
    try {
        const { name, email, phone, company, projectType, budget, timeline, description } = req.body;
        
        const ticket = {
            id: Date.now(),
            type: 'quote',
            name,
            email,
            phone,
            company,
            projectType,
            budget,
            timeline,
            description,
            status: 'new',
            timestamp: new Date().toISOString(),
            documents: req.files ? req.files.map(f => f.filename) : []
        };
        
        supportTickets.push(ticket);
        
        const emailHtml = `
            <h2>Quote Request Received - ${process.env.COMPANY_NAME || 'Trexo Engineering'}</h2>
            <p>Dear ${name},</p>
            <p>We have received your quote request and will prepare a proposal within 48 hours.</p>
            <p><strong>Your quote ID:</strong> ${ticket.id}</p>
        `;
        
        await sendEmail(email, 'Quote Request Received', '', emailHtml);
        
        console.log('💰 New quote request:', ticket.id);
        res.json({ 
            success: true, 
            message: 'Your quote request has been received!', 
            ticketId: ticket.id 
        });
    } catch (error) {
        console.error('❌ Quote request error:', error);
        res.status(500).json({ error: 'Failed to submit quote request' });
    }
});

// ===================================================================
// ADMIN DASHBOARD ROUTES
// ===================================================================

// Get dashboard stats
app.get('/api/admin/dashboard', requireAdmin, (req, res) => {
    try {
        const stats = {
            totalTransactions: transactions.length,
            totalTickets: supportTickets.length,
            newTickets: supportTickets.filter(t => t.status === 'new').length,
            totalRevenue: transactions
                .filter(t => t.status === 'completed')
                .reduce((sum, t) => sum + t.amount, 0),
            recentTransactions: transactions.slice(-5).reverse(),
            recentTickets: supportTickets.slice(-5).reverse()
        };
        
        res.json(stats);
    } catch (error) {
        console.error('❌ Dashboard stats error:', error);
        res.status(500).json({ error: 'Failed to load dashboard' });
    }
});

// Get all tickets
app.get('/api/admin/tickets', requireAdmin, (req, res) => {
    try {
        res.json({
            tickets: supportTickets.reverse(),
            pagination: { total: 1, current: 1, count: supportTickets.length }
        });
    } catch (error) {
        console.error('❌ Tickets loading error:', error);
        res.status(500).json({ error: 'Failed to load tickets' });
    }
});

// Get all transactions
app.get('/api/admin/transactions', requireAdmin, (req, res) => {
    try {
        res.json({
            transactions: transactions.reverse(),
            pagination: { total: 1, current: 1, count: transactions.length }
        });
    } catch (error) {
        console.error('❌ Transactions loading error:', error);
        res.status(500).json({ error: 'Failed to load transactions' });
    }
});

// Update ticket
app.put('/api/admin/tickets/:id', requireAdmin, async (req, res) => {
    try {
        const ticketId = parseInt(req.params.id);
        const { status, response } = req.body;
        
        const ticket = supportTickets.find(t => t.id === ticketId);
        if (!ticket) {
            return res.status(404).json({ error: 'Ticket not found' });
        }
        
        if (status) ticket.status = status;
        if (response) {
            if (!ticket.responses) ticket.responses = [];
            ticket.responses.push({
                message: response,
                timestamp: new Date().toISOString(),
                adminName: req.session.name
            });
        }
        
        ticket.updatedAt = new Date().toISOString();
        
        res.json({ success: true, ticket });
    } catch (error) {
        console.error('❌ Ticket update error:', error);
        res.status(500).json({ error: 'Failed to update ticket' });
    }
});

// ===================================================================
// CLIENT DASHBOARD ROUTES
// ===================================================================

// Client dashboard data
app.get('/api/client/dashboard', requireAuth, (req, res) => {
    try {
        const userTransactions = transactions.filter(t => 
            t.customerInfo && t.customerInfo.email === req.session.email
        );
        
        const userTickets = supportTickets.filter(t => 
            t.email === req.session.email
        );
        
        const stats = {
            totalTransactions: userTransactions.length,
            totalSpent: userTransactions
                .filter(t => t.status === 'completed')
                .reduce((sum, t) => sum + t.amount, 0),
            activeTickets: userTickets.filter(t => t.status !== 'closed').length,
            lastPayment: userTransactions.length > 0 ? 
                userTransactions[userTransactions.length - 1].timestamp : null
        };
        
        res.json({
            stats,
            recentTransactions: userTransactions.slice(-5).reverse(),
            recentTickets: userTickets.slice(-3).reverse()
        });
    } catch (error) {
        console.error('❌ Client dashboard error:', error);
        res.status(500).json({ error: 'Failed to load dashboard' });
    }
});

// ===================================================================
// STATIC FILES AND API ROUTES
// ===================================================================

// Serve static files
app.use(express.static(__dirname));

// Company info API
app.get('/api/company-info', (req, res) => {
    res.json({
        name: process.env.COMPANY_NAME || 'Trexo Engineering & Construction',
        email: process.env.COMPANY_EMAIL || 'info@trexo.com',
        phone: process.env.COMPANY_PHONE || '(555) 123-4567',
        address: process.env.COMPANY_ADDRESS || '123 Construction Ave, City, State 12345'
    });
});

// Health check
app.get('/api/health', (req, res) => {
    res.json({
        status: 'OK',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        environment: process.env.NODE_ENV || 'development'
    });
});

// ===================================================================
// PAGE ROUTES
// ===================================================================

app.get('/login', (req, res) => {
    res.sendFile(path.join(__dirname, 'login.html'));
});

app.get('/signup', (req, res) => {
    res.sendFile(path.join(__dirname, 'signup.html'));
});

app.get('/register', (req, res) => {
    res.sendFile(path.join(__dirname, 'signup.html'));
});

app.get('/admin', (req, res) => {
    if (req.session && req.session.userId && req.session.role === 'admin') {
        res.sendFile(path.join(__dirname, 'admin.html'));
    } else {
        res.redirect('/login');
    }
});

app.get('/dashboard', (req, res) => {
    if (req.session && req.session.userId && req.session.role === 'client') {
        res.sendFile(path.join(__dirname, 'dashboard.html'));
    } else {
        res.redirect('/login');
    }
});

// Fallback to index.html
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'index.html'));
});

// ===================================================================
// ERROR HANDLING AND SERVER START
// ===================================================================

// Global error handler
app.use((err, req, res, next) => {
    console.error('❌ Server Error:', err.message);
    res.status(err.status || 500).json({ 
        error: process.env.NODE_ENV === 'production' ? 'Internal server error' : err.message 
    });
});

// Start server
app.listen(PORT, () => {
    console.log('='.repeat(60));
    console.log('🚀 TREXO ENGINEERING & CONSTRUCTION SERVER');
    console.log('='.repeat(60));
    console.log(`📡 Server running on: http://localhost:${PORT}`);
    console.log(`🏠 Main Website: http://localhost:${PORT}`);
    console.log(`👤 Admin Panel: http://localhost:${PORT}/admin`);
    console.log(`🔐 Login Page: http://localhost:${PORT}/login`);
    console.log(`📝 Sign Up: http://localhost:${PORT}/signup`);
    console.log(`📊 Client Dashboard: http://localhost:${PORT}/dashboard`);
    console.log('='.repeat(60));
    console.log('🔐 Default Admin Credentials:');
    console.log(`   Email: ${process.env.ADMIN_EMAIL || 'admin@trexo.com'}`);
    console.log(`   Password: ${process.env.ADMIN_PASSWORD || 'admin123'}`);
    console.log('='.repeat(60));
    console.log(`📁 Upload directory: ${uploadPath}`);
    console.log(`🌍 Environment: ${process.env.NODE_ENV || 'development'}`);
    console.log(`📧 Email configured: ${process.env.EMAIL_USER ? 'Yes' : 'No (demo mode)'}`);
    console.log('='.repeat(60));
});

// Graceful shutdown
process.on('SIGTERM', () => {
    console.log('SIGTERM received, shutting down gracefully');
    process.exit(0);
});

process.on('SIGINT', () => {
    console.log('SIGINT received, shutting down gracefully');
    process.exit(0);
});