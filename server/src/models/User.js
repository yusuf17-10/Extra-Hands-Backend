const mongoose = require('mongoose');

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    phone: { type: String, required: true, unique: true, match: /^\d{10}$/ },
    passwordHash: { type: String, required: true, select: false },
    role: { type: String, required: true, enum: ['owner', 'worker'] },
    shopName: { type: String, trim: true },
    shopType: { type: String, enum: ['retail', 'bakery'] },
    shopAddress: { type: String, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false }, versionKey: false }
);

userSchema.pre('validate', function preValidate(next) {
  if (this.role === 'owner' && (!this.shopName || !this.shopType || !this.shopAddress)) {
    this.invalidate('shopName', 'Shop name, type, and address are required for owners');
  }
  next();
});

module.exports = mongoose.model('User', userSchema);
