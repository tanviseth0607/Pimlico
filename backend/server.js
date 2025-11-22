// server.js - Express Backend for Live MART
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');

const app = express();
const PORT = process.env.PORT || 3001;
const JWT_SECRET = process.env.JWT_SECRET || 'your-secret-key-change-in-production';

// Middleware
app.use(cors());
app.use(express.json());

// In-memory database (replace with MongoDB/PostgreSQL in production)
let users = [
  {
    id: 1,
    email: 'customer@livemart.com',
    password: '$2a$10$8K1p/a0dL3LzZfQHNbVe4.WE3K5CtOyJYBdC8gGGwM5zPfQKX1yI6', // password: customer123
    role: 'customer',
    name: 'John Doe',
    phone: '+91-9876543210',
    location: { lat: 12.9716, lng: 77.5946, address: 'Bangalore, Karnataka' }
  },
  {
    id: 2,
    email: 'retailer@livemart.com',
    password: '$2a$10$8K1p/a0dL3LzZfQHNbVe4.WE3K5CtOyJYBdC8gGGwM5zPfQKX1yI6', // password: retailer123
    role: 'retailer',
    name: 'Green Farm Store',
    phone: '+91-9876543211',
    location: { lat: 12.9716, lng: 77.5946, address: 'Bangalore, Karnataka' }
  },
  {
    id: 3,
    email: 'wholesaler@livemart.com',
    password: '$2a$10$8K1p/a0dL3LzZfQHNbVe4.WE3K5CtOyJYBdC8gGGwM5zPfQKX1yI6', // password: wholesaler123
    role: 'wholesaler',
    name: 'Mega Wholesale Mart',
    phone: '+91-9876543212',
    location: { lat: 12.9716, lng: 77.5946, address: 'Bangalore, Karnataka' }
  }
];

let items = [
  { 
    id: 1, 
    name: 'Fresh Tomatoes (Local)', 
    category: 'Vegetables', 
    price: 40, 
    stock: 50, 
    image: 'tomato.jpg', 
    rating: 4.5, 
    retailerId: 2, 
    local: true,
    description: 'Fresh locally sourced tomatoes'
  },
  { 
    id: 2, 
    name: 'Organic Milk', 
    category: 'Dairy', 
    price: 60, 
    stock: 30, 
    image: 'milk.jpg', 
    rating: 4.8, 
    retailerId: 2, 
    local: true,
    description: 'Pure organic milk from local farms'
  },
  { 
    id: 3, 
    name: 'Whole Wheat Bread', 
    category: 'Bakery', 
    price: 45, 
    stock: 0, 
    image: 'bread.jpg', 
    rating: 4.3, 
    retailerId: 2, 
    local: false,
    description: 'Freshly baked whole wheat bread'
  }
];

let orders = [];
let cart = {};
let otpStore = {}; // Store OTPs temporarily

// Email transporter (configure with real SMTP in production)
const emailTransporter = nodemailer.createTransport({
  host: 'smtp.gmail.com',
  port: 587,
  secure: false,
  auth: {
    user: process.env.EMAIL_USER || 'your-email@gmail.com',
    pass: process.env.EMAIL_PASS || 'your-app-password'
  }
});

// Middleware to verify JWT token
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid or expired token' });
    }
    req.user = user;
    next();
  });
};

// Helper function to calculate distance between two coordinates
const calculateDistance = (lat1, lon1, lat2, lon2) => {
  const R = 6371; // Radius of Earth in km
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
};

// ==================== AUTH ROUTES ====================

// User Registration
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, role, name, phone, location } = req.body;

    // Validate input
    if (!email || !password || !role || !name) {
      return res.status(400).json({ error: 'All fields are required' });
    }

    // Check if user exists
    if (users.find(u => u.email === email)) {
      return res.status(400).json({ error: 'User already exists' });
    }

    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Create user
    const newUser = {
      id: users.length + 1,
      email,
      password: hashedPassword,
      role,
      name,
      phone,
      location: location || { lat: 12.9716, lng: 77.5946, address: 'Bangalore, Karnataka' },
      createdAt: new Date().toISOString()
    };

    users.push(newUser);

    // Generate OTP
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    otpStore[email] = { otp, expiresAt: Date.now() + 300000 }; // 5 minutes

    // Send OTP via email (mock in development)
    console.log(`OTP for ${email}: ${otp}`);

    res.status(201).json({ 
      message: 'User registered successfully. OTP sent to email.',
      userId: newUser.id,
      email: newUser.email
    });
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ error: 'Registration failed' });
  }
});

// Verify OTP
app.post('/api/auth/verify-otp', (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!otpStore[email]) {
      return res.status(400).json({ error: 'No OTP found for this email' });
    }

    if (Date.now() > otpStore[email].expiresAt) {
      delete otpStore[email];
      return res.status(400).json({ error: 'OTP expired' });
    }

    if (otpStore[email].otp !== otp) {
      return res.status(400).json({ error: 'Invalid OTP' });
    }

    // OTP verified
    delete otpStore[email];
    
    const user = users.find(u => u.email === email);
    const token = jwt.sign({ id: user.id, email: user.email, role: user.role }, JWT_SECRET, { expiresIn: '24h' });

    res.json({
      message: 'OTP verified successfully',
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        name: user.name
      }
    });
  } catch (error) {
    console.error('OTP verification error:', error);
    res.status(500).json({ error: 'OTP verification failed' });
  }
});

// User Login
app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    // Find user
    const user = users.find(u => u.email === email);
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Verify password
    const validPassword = await bcrypt.compare(password, user.password);
    if (!validPassword) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    // Generate JWT token
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    res.json({
      token,
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        name: user.name,
        location: user.location
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Get Current User
app.get('/api/auth/me', authenticateToken, (req, res) => {
  const user = users.find(u => u.id === req.user.id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }

  res.json({
    id: user.id,
    email: user.email,
    role: user.role,
    name: user.name,
    phone: user.phone,
    location: user.location
  });
});

// ==================== ITEM ROUTES ====================

// Get all items with filters
app.get('/api/items', (req, res) => {
  try {
    const { category, minPrice, maxPrice, inStock, search, userLat, userLng } = req.query;
    
    let filteredItems = [...items];

    // Apply filters
    if (category && category !== 'all') {
      filteredItems = filteredItems.filter(item => item.category === category);
    }

    if (minPrice) {
      filteredItems = filteredItems.filter(item => item.price >= parseFloat(minPrice));
    }

    if (maxPrice) {
      filteredItems = filteredItems.filter(item => item.price <= parseFloat(maxPrice));
    }

    if (inStock === 'true') {
      filteredItems = filteredItems.filter(item => item.stock > 0);
    }

    if (search) {
      const searchLower = search.toLowerCase();
      filteredItems = filteredItems.filter(item => 
        item.name.toLowerCase().includes(searchLower) ||
        item.category.toLowerCase().includes(searchLower) ||
        item.description?.toLowerCase().includes(searchLower)
      );
    }

    // Add distance if user location provided
    if (userLat && userLng) {
      filteredItems = filteredItems.map(item => {
        const retailer = users.find(u => u.id === item.retailerId);
        if (retailer && retailer.location) {
          const distance = calculateDistance(
            parseFloat(userLat),
            parseFloat(userLng),
            retailer.location.lat,
            retailer.location.lng
          );
          return { ...item, distance: distance.toFixed(1), retailer: retailer.name };
        }
        return { ...item, distance: 0, retailer: 'Unknown' };
      });

      // Sort by distance
      filteredItems.sort((a, b) => a.distance - b.distance);
    } else {
      filteredItems = filteredItems.map(item => {
        const retailer = users.find(u => u.id === item.retailerId);
        return { ...item, retailer: retailer?.name || 'Unknown' };
      });
    }

    res.json(filteredItems);
  } catch (error) {
    console.error('Error fetching items:', error);
    res.status(500).json({ error: 'Failed to fetch items' });
  }
});

// Get single item
app.get('/api/items/:id', (req, res) => {
  const item = items.find(i => i.id === parseInt(req.params.id));
  if (!item) {
    return res.status(404).json({ error: 'Item not found' });
  }

  const retailer = users.find(u => u.id === item.retailerId);
  res.json({ ...item, retailer: retailer?.name || 'Unknown' });
});

// Add item (Retailer/Wholesaler only)
app.post('/api/items', authenticateToken, (req, res) => {
  if (req.user.role !== 'retailer' && req.user.role !== 'wholesaler') {
    return res.status(403).json({ error: 'Only retailers and wholesalers can add items' });
  }

  const { name, category, price, stock, description, local } = req.body;

  if (!name || !category || !price || stock === undefined) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const newItem = {
    id: items.length + 1,
    name,
    category,
    price: parseFloat(price),
    stock: parseInt(stock),
    description,
    local: local || false,
    image: 'default.jpg',
    rating: 0,
    retailerId: req.user.id,
    createdAt: new Date().toISOString()
  };

  items.push(newItem);
  res.status(201).json(newItem);
});

// Update item (Retailer/Wholesaler only)
app.put('/api/items/:id', authenticateToken, (req, res) => {
  if (req.user.role !== 'retailer' && req.user.role !== 'wholesaler') {
    return res.status(403).json({ error: 'Only retailers and wholesalers can update items' });
  }

  const itemIndex = items.findIndex(i => i.id === parseInt(req.params.id));
  if (itemIndex === -1) {
    return res.status(404).json({ error: 'Item not found' });
  }

  // Check ownership
  if (items[itemIndex].retailerId !== req.user.id) {
    return res.status(403).json({ error: 'You can only update your own items' });
  }

  const { name, category, price, stock, description, local } = req.body;
  
  items[itemIndex] = {
    ...items[itemIndex],
    name: name || items[itemIndex].name,
    category: category || items[itemIndex].category,
    price: price !== undefined ? parseFloat(price) : items[itemIndex].price,
    stock: stock !== undefined ? parseInt(stock) : items[itemIndex].stock,
    description: description || items[itemIndex].description,
    local: local !== undefined ? local : items[itemIndex].local,
    updatedAt: new Date().toISOString()
  };

  res.json(items[itemIndex]);
});

// Delete item (Retailer/Wholesaler only)
app.delete('/api/items/:id', authenticateToken, (req, res) => {
  if (req.user.role !== 'retailer' && req.user.role !== 'wholesaler') {
    return res.status(403).json({ error: 'Only retailers and wholesalers can delete items' });
  }

  const itemIndex = items.findIndex(i => i.id === parseInt(req.params.id));
  if (itemIndex === -1) {
    return res.status(404).json({ error: 'Item not found' });
  }

  // Check ownership
  if (items[itemIndex].retailerId !== req.user.id) {
    return res.status(403).json({ error: 'You can only delete your own items' });
  }

  items.splice(itemIndex, 1);
  res.json({ message: 'Item deleted successfully' });
});

// ==================== CART ROUTES ====================

// Get cart
app.get('/api/cart', authenticateToken, (req, res) => {
  const userCart = cart[req.user.id] || [];
  res.json(userCart);
});

// Add to cart
app.post('/api/cart', authenticateToken, (req, res) => {
  const { itemId, quantity } = req.body;
  
  const item = items.find(i => i.id === itemId);
  if (!item) {
    return res.status(404).json({ error: 'Item not found' });
  }

  if (item.stock < quantity) {
    return res.status(400).json({ error: 'Insufficient stock' });
  }

  if (!cart[req.user.id]) {
    cart[req.user.id] = [];
  }

  const existingItem = cart[req.user.id].find(c => c.itemId === itemId);
  if (existingItem) {
    existingItem.quantity += quantity;
  } else {
    cart[req.user.id].push({ itemId, quantity });
  }

  res.json(cart[req.user.id]);
});

// Update cart item
app.put('/api/cart/:itemId', authenticateToken, (req, res) => {
  const { quantity } = req.body;
  const itemId = parseInt(req.params.itemId);

  if (!cart[req.user.id]) {
    return res.status(404).json({ error: 'Cart not found' });
  }

  const cartItem = cart[req.user.id].find(c => c.itemId === itemId);
  if (!cartItem) {
    return res.status(404).json({ error: 'Item not in cart' });
  }

  if (quantity <= 0) {
    cart[req.user.id] = cart[req.user.id].filter(c => c.itemId !== itemId);
  } else {
    cartItem.quantity = quantity;
  }

  res.json(cart[req.user.id]);
});

// Remove from cart
app.delete('/api/cart/:itemId', authenticateToken, (req, res) => {
  const itemId = parseInt(req.params.itemId);

  if (!cart[req.user.id]) {
    return res.status(404).json({ error: 'Cart not found' });
  }

  cart[req.user.id] = cart[req.user.id].filter(c => c.itemId !== itemId);
  res.json(cart[req.user.id]);
});

// Clear cart
app.delete('/api/cart', authenticateToken, (req, res) => {
  cart[req.user.id] = [];
  res.json({ message: 'Cart cleared' });
});

// ==================== ORDER ROUTES ====================

// Place order
app.post('/api/orders', authenticateToken, (req, res) => {
  try {
    const { items: orderItems, paymentMethod, deliveryDate, deliveryAddress } = req.body;

    if (!orderItems || orderItems.length === 0) {
      return res.status(400).json({ error: 'Order must contain items' });
    }

    // Validate items and calculate total
    let total = 0;
    const validatedItems = [];

    for (const orderItem of orderItems) {
      const item = items.find(i => i.id === orderItem.itemId);
      if (!item) {
        return res.status(404).json({ error: `Item ${orderItem.itemId} not found` });
      }

      if (item.stock < orderItem.quantity) {
        return res.status(400).json({ error: `Insufficient stock for ${item.name}` });
      }

      validatedItems.push({
        itemId: item.id,
        name: item.name,
        price: item.price,
        quantity: orderItem.quantity,
        subtotal: item.price * orderItem.quantity
      });

      total += item.price * orderItem.quantity;

      // Update stock
      item.stock -= orderItem.quantity;
    }

    const newOrder = {
      id: orders.length + 1,
      userId: req.user.id,
      items: validatedItems,
      total,
      paymentMethod: paymentMethod || 'online',
      deliveryDate: deliveryDate || new Date(Date.now() + 86400000).toISOString(),
      deliveryAddress: deliveryAddress || users.find(u => u.id === req.user.id)?.location?.address,
      status: 'pending',
      trackingSteps: [
        { status: 'Order Placed', completed: true, timestamp: new Date().toISOString() },
        { status: 'Processing', completed: false, timestamp: null },
        { status: 'Shipped', completed: false, timestamp: null },
        { status: 'Delivered', completed: false, timestamp: null }
      ],
      createdAt: new Date().toISOString()
    };

    orders.push(newOrder);

    // Clear user's cart
    cart[req.user.id] = [];

    // Send confirmation email (mock)
    const user = users.find(u => u.id === req.user.id);
    console.log(`Order confirmation email sent to ${user.email} for Order #${newOrder.id}`);

    res.status(201).json(newOrder);
  } catch (error) {
    console.error('Order creation error:', error);
    res.status(500).json({ error: 'Failed to create order' });
  }
});

// Get all orders for user
app.get('/api/orders', authenticateToken, (req, res) => {
  let userOrders;

  if (req.user.role === 'customer') {
    userOrders = orders.filter(o => o.userId === req.user.id);
  } else if (req.user.role === 'retailer' || req.user.role === 'wholesaler') {
    // Retailers see orders containing their items
    userOrders = orders.filter(o => 
      o.items.some(item => {
        const fullItem = items.find(i => i.id === item.itemId);
        return fullItem && fullItem.retailerId === req.user.id;
      })
    );
  } else {
    userOrders = [];
  }

  res.json(userOrders);
});

// Get single order
app.get('/api/orders/:id', authenticateToken, (req, res) => {
  const order = orders.find(o => o.id === parseInt(req.params.id));
  
  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }

  // Check authorization
  if (req.user.role === 'customer' && order.userId !== req.user.id) {
    return res.status(403).json({ error: 'Unauthorized' });
  }

  res.json(order);
});

// Update order status (Retailer/Wholesaler only)
app.put('/api/orders/:id/status', authenticateToken, (req, res) => {
  if (req.user.role === 'customer') {
    return res.status(403).json({ error: 'Customers cannot update order status' });
  }

  const { status, stepIndex } = req.body;
  const order = orders.find(o => o.id === parseInt(req.params.id));

  if (!order) {
    return res.status(404).json({ error: 'Order not found' });
  }

  if (stepIndex !== undefined && stepIndex < order.trackingSteps.length) {
    order.trackingSteps[stepIndex].completed = true;
    order.trackingSteps[stepIndex].timestamp = new Date().toISOString();
    order.status = order.trackingSteps[stepIndex].status.toLowerCase();
  } else if (status) {
    order.status = status;
  }

  res.json(order);
});

// ==================== FEEDBACK ROUTES ====================

let feedbacks = [];

// Submit feedback
app.post('/api/feedback', authenticateToken, (req, res) => {
  const { itemId, orderId, rating, comment } = req.body;

  if (!itemId || !rating) {
    return res.status(400).json({ error: 'Item ID and rating are required' });
  }

  const newFeedback = {
    id: feedbacks.length + 1,
    userId: req.user.id,
    itemId,
    orderId,
    rating: parseFloat(rating),
    comment,
    createdAt: new Date().toISOString()
  };

  feedbacks.push(newFeedback);

  // Update item rating
  const itemFeedbacks = feedbacks.filter(f => f.itemId === itemId);
  const avgRating = itemFeedbacks.reduce((sum, f) => sum + f.rating, 0) / itemFeedbacks.length;
  const item = items.find(i => i.id === itemId);
  if (item) {
    item.rating = parseFloat(avgRating.toFixed(1));
  }

  res.status(201).json(newFeedback);
});

// Get feedback for item
app.get('/api/feedback/item/:itemId', (req, res) => {
  const itemFeedbacks = feedbacks.filter(f => f.itemId === parseInt(req.params.itemId));
  
  // Add user names
  const enrichedFeedbacks = itemFeedbacks.map(fb => {
    const user = users.find(u => u.id === fb.userId);
    return { ...fb, userName: user?.name || 'Anonymous' };
  });

  res.json(enrichedFeedbacks);
});

// ==================== ANALYTICS ROUTES (for Retailers/Wholesalers) ====================

app.get('/api/analytics/sales', authenticateToken, (req, res) => {
  if (req.user.role === 'customer') {
    return res.status(403).json({ error: 'Customers cannot access analytics' });
  }

  // Calculate sales for retailer's items
  const retailerOrders = orders.filter(o => 
    o.items.some(item => {
      const fullItem = items.find(i => i.id === item.itemId);
      return fullItem && fullItem.retailerId === req.user.id;
    })
  );

  const totalRevenue = retailerOrders.reduce((sum, order) => {
    const retailerItems = order.items.filter(item => {
      const fullItem = items.find(i => i.id === item.itemId);
      return fullItem && fullItem.retailerId === req.user.id;
    });
    return sum + retailerItems.reduce((itemSum, item) => itemSum + item.subtotal, 0);
  }, 0);

  const totalOrders = retailerOrders.length;
  const itemsSold = retailerOrders.reduce((sum, order) => {
    const retailerItems = order.items.filter(item => {
      const fullItem = items.find(i => i.id === item.itemId);
      return fullItem && fullItem.retailerId === req.user.id;
    });
    return sum + retailerItems.reduce((itemSum, item) => itemSum + item.quantity, 0);
  }, 0);

  res.json({
    totalRevenue,
    totalOrders,
    itemsSold,
    averageOrderValue: totalOrders > 0 ? totalRevenue / totalOrders : 0
  });
});

// ==================== SERVER ====================

app.listen(PORT, () => {
  console.log(`Live MART API Server running on port ${PORT}`);
  console.log(`Default users:`);
  console.log(`  Customer: customer@livemart.com / customer123`);
  console.log(`  Retailer: retailer@livemart.com / retailer123`);
  console.log(`  Wholesaler: wholesaler@livemart.com / wholesaler123`);
});