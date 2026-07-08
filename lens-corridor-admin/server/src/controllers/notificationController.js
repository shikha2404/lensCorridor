const mongoose = require('mongoose');
const Notification = require('../models/Notification');

const toObjectId = (value) => {
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    return null;
  }

  return new mongoose.Types.ObjectId(value);
};

const mapNotificationSummary = (document) => ({
  id: document._id.toString(),
  kind: document.kind || 'return',
  title: document.title || '',
  body: document.body || '',
  entityType: document.entityType || 'return',
  entityId: document.entityId ? document.entityId.toString() : '',
  status: document.status || '',
  customerName: document.customerName || '',
  customerPhone: document.customerPhone || '',
  referenceNumber: document.referenceNumber || '',
  unread: Boolean(document.unread),
  store: {
    id: document.store?._id ? document.store._id.toString() : '',
    name: document.store?.storeName || '',
    code: document.store?.storeCode || '',
  },
  createdAt: document.createdAt,
  updatedAt: document.updatedAt,
});

const listNotifications = async (req, res) => {
  try {
    const storeId = String(req.query?.storeId || '').trim();
    const limit = Math.min(Math.max(Number.parseInt(String(req.query?.limit || '25'), 10) || 25, 1), 100);
    const filter = {};
    const storeObjectId = toObjectId(storeId);

    if (storeId && storeObjectId) {
      filter.store = storeObjectId;
    }

    const documents = await Notification.find(filter)
      .populate('store', 'storeName storeCode')
      .sort({ createdAt: -1 })
      .limit(limit);

    res.json({
      success: true,
      data: documents.map(mapNotificationSummary),
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message || 'Failed to fetch notifications',
    });
  }
};

module.exports = {
  listNotifications,
};
