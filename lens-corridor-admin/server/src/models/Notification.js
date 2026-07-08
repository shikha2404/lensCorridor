const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  kind: {
    type: String,
    enum: ['repair', 'return', 'exchange'],
    required: true,
    index: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
  },
  body: {
    type: String,
    required: true,
    trim: true,
  },
  entityType: {
    type: String,
    enum: ['repair', 'return'],
    required: true,
  },
  entityId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
    index: true,
  },
  status: {
    type: String,
    default: '',
    trim: true,
  },
  store: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Store',
    default: null,
    index: true,
  },
  customerName: {
    type: String,
    default: '',
    trim: true,
  },
  customerPhone: {
    type: String,
    default: '',
    trim: true,
  },
  referenceNumber: {
    type: String,
    default: '',
    trim: true,
  },
  unread: {
    type: Boolean,
    default: true,
  },
}, { timestamps: true });

module.exports = mongoose.model('Notification', notificationSchema);
