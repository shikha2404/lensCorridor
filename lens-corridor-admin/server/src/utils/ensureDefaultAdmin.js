const bcrypt = require('bcryptjs');
const Admin = require('../models/Admin');

const DEFAULT_ADMIN_EMAIL = 'admin@lenscorridor.com';
const DEFAULT_ADMIN_PASSWORD = 'LensCorridor@2026';
const LEGACY_ADMIN_EMAIL = 'admin@example.com';
const LEGACY_ADMIN_PASSWORDS = ['password'];

const normalizeAdminEmail = (value = '') => {
  const input = String(value || '').trim();
  const markdownMatch = input.match(/\[([^\]]+)\]\(mailto:([^)]+)\)/i);

  if (markdownMatch) {
    return (markdownMatch[2] || markdownMatch[1] || '').trim().toLowerCase();
  }

  return input.replace(/^mailto:/i, '').trim().toLowerCase();
};

const getDefaultAdminConfig = () => ({
  name: process.env.ADMIN_NAME || 'Super Admin',
  email: normalizeAdminEmail(process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL),
  password: process.env.ADMIN_PASSWORD || DEFAULT_ADMIN_PASSWORD,
  role: process.env.ADMIN_ROLE || 'admin',
  status: 'active',
});

const ensureDefaultAdmin = async () => {
  const defaultAdmin = getDefaultAdminConfig();
  const configuredEmail = String(process.env.ADMIN_EMAIL || DEFAULT_ADMIN_EMAIL).trim().toLowerCase();
  const candidateEmails = [...new Set([
    defaultAdmin.email,
    configuredEmail,
    configuredEmail.replace(/^mailto:/i, ''),
    LEGACY_ADMIN_EMAIL,
  ].filter(Boolean))];
  const existingAdmin = await Admin.findOne({ email: { $in: candidateEmails } });

  if (existingAdmin) {
    let shouldSave = false;

    if (existingAdmin.email !== defaultAdmin.email) {
      existingAdmin.email = defaultAdmin.email;
      shouldSave = true;
    }

    if (!existingAdmin.name && defaultAdmin.name) {
      existingAdmin.name = defaultAdmin.name;
      shouldSave = true;
    }

    if (!existingAdmin.role && defaultAdmin.role) {
      existingAdmin.role = defaultAdmin.role;
      shouldSave = true;
    }

    if (existingAdmin.status !== 'active') {
      existingAdmin.status = 'active';
      shouldSave = true;
    }

    const usesLegacyPassword = await Promise.all(
      LEGACY_ADMIN_PASSWORDS.map((legacyPassword) => bcrypt.compare(legacyPassword, existingAdmin.password))
    ).then((results) => results.some(Boolean));

    if (usesLegacyPassword && defaultAdmin.password !== LEGACY_ADMIN_PASSWORDS[0]) {
      existingAdmin.password = await bcrypt.hash(defaultAdmin.password, 10);
      shouldSave = true;
    }

    if (shouldSave) {
      await existingAdmin.save();
    }

    return existingAdmin;
  }

  const hashedPassword = await bcrypt.hash(defaultAdmin.password, 10);

  return Admin.create({
    name: defaultAdmin.name,
    email: defaultAdmin.email,
    password: hashedPassword,
    role: defaultAdmin.role,
    status: defaultAdmin.status,
  });
};

module.exports = { ensureDefaultAdmin, getDefaultAdminConfig, normalizeAdminEmail };
