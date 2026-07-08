const Notification = require('../models/Notification');

const createAppNotification = async (input = {}) => {
  const kind = input.kind === 'exchange'
    ? 'exchange'
    : input.kind === 'repair'
      ? 'repair'
      : 'return';

  if (!input.title || !input.body || !input.entityId) {
    return null;
  }

  return Notification.create({
    kind,
    title: String(input.title).trim(),
    body: String(input.body).trim(),
    entityType: input.entityType === 'repair' ? 'repair' : 'return',
    entityId: input.entityId,
    status: String(input.status || '').trim(),
    store: input.storeId || null,
    customerName: String(input.customerName || '').trim(),
    customerPhone: String(input.customerPhone || '').trim(),
    referenceNumber: String(input.referenceNumber || '').trim(),
    unread: true,
  });
};

module.exports = {
  createAppNotification,
};
