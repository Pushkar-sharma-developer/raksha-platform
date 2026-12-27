import mongoose from 'mongoose';

const noteSchema = new mongoose.Schema(
  {
    authorRole: { type: String, enum: ['admin', 'agent', 'system'], required: true },
    authorName: { type: String, default: 'R.A.K.S.H.A Team' },
    message: { type: String, required: true },
    visibleToUser: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const userSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  passwordHash: { type: String, required: true },
  verified: { type: Boolean, default: false },
  otpHash: { type: String, default: null },
  otpExpiresAt: { type: Date, default: null },
  otpPurpose: { type: String, enum: ['signup', 'login', 'reset', null], default: null },
  preferredLanguage: { type: String, enum: ['en', 'hi', 'hinglish'], default: 'en' },
  sessionInvalidBefore: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
});

const agentSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  role: { type: String, default: 'Support Agent', trim: true },
  gender: { type: String, enum: ['female', 'male', 'unspecified'], default: 'unspecified' },
  bio: { type: String, default: '' },
  languages: { type: [String], default: ['English', 'Hindi'] },
  specialty: { type: String, default: 'Cyber Harassment & Portal Filing' },
  isLeadership: { type: Boolean, default: false },
  photoUrl: { type: String, default: '' },
  username: { type: String, trim: true, lowercase: true, unique: true, sparse: true },
  passwordHash: { type: String, default: null },
  active: { type: Boolean, default: true },
  sessionInvalidBefore: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now }
});

const associateSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  websiteUrl: { type: String, default: '' },
  logoUrl: { type: String, default: '' },
  tier: { type: String, enum: ['Partner', 'Bronze', 'Silver', 'Gold'], default: 'Partner' },
  description: { type: String, default: '' },
  createdAt: { type: Date, default: Date.now }
});

const complaintSchema = new mongoose.Schema({
  refId: { type: String, required: true, unique: true, index: true },
  trackingPinHash: { type: String, required: true },
  anonymous: { type: Boolean, default: true },
  preferFemaleAgent: { type: Boolean, default: false },
  assistanceMode: {
    type: String,
    enum: ['guided_self_filing', 'agent_assisted'],
    default: 'agent_assisted'
  },
  isMinor: { type: Boolean, default: false },
  consentRecord: {
    consentAccepted: { type: Boolean, default: true },
    authorizationAccepted: { type: Boolean, default: false },
    consentTimestamp: { type: Date, default: Date.now },
    consentVersion: { type: String, default: '2026-v3' }
  },
  safeguards: {
    requiresHumanReview: { type: Boolean, default: false },
    humanReviewedAt: { type: Date, default: null },
    humanReviewedBy: { type: String, default: null }
  },
  retention: {
    retentionDays: { type: Number, default: 365 },
    retainUntil: { type: Date, default: () => new Date(Date.now() + 365 * 86400 * 1000) }
  },
  preferredLanguage: { type: String, enum: ['en', 'hi', 'hinglish'], default: 'en' },
  name: { type: String, default: '' },
  victimCityState: { type: String, default: '' },
  contactType: {
    type: String,
    enum: ['phone', 'whatsapp', 'email', 'instagram', 'telegram', 'other'],
    default: 'phone'
  },
  contact: { type: String, required: true },
  contactVerificationStatus: { type: String, enum: ['unverified', 'verified'], default: 'unverified' },
  contactVerifiedBy: { type: String, enum: ['none', 'email', 'instagram'], default: 'none' },
  verifiedContactValue: { type: String, default: '' },
  submittedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  incidentType: { type: String, required: true },
  platform: { type: String, default: '' },
  platformCategory: { type: String, enum: ['Instagram', 'Facebook', 'WhatsApp', 'Phone Call', 'Other'], default: 'Instagram' },
  platformOther: { type: String, default: '' },
  incidentDate: { type: String, default: '' },
  urgency: { type: String, default: 'Recent' },
  description: { type: String, required: true },
  evidence: { type: String, default: '' },
  proofScreenshots: {
    type: [
      {
        dataUrl: { type: String, required: true },
        label: { type: String, default: 'Proof screenshot' }
      }
    ],
    default: []
  },
  suspectInfo: {
    identifier: { type: String, default: '' },
    handle: { type: String, default: '' },
    profileUrl: { type: String, default: '' },
    phoneOrUpi: { type: String, default: '' },
    demandAmount: { type: String, default: '' },
    realName: { type: String, default: '' },
    realNameUnknown: { type: Boolean, default: false },
    otherDetails: { type: String, default: '' },
    accountDeletedOrBlocked: { type: Boolean, default: false },
    profileConfirmed: { type: String, enum: ['', 'yes', 'no', 'not_sure'], default: '' }
  },
  stopNciiStatus: { type: String, enum: ['not_needed', 'pending', 'completed'], default: 'not_needed' },
  status: {
    type: String,
    enum: ['Pending Review', 'Under Investigation', 'Filed with Portal', 'Resolved'],
    default: 'Pending Review'
  },
  lastNotifiedStatus: { type: String, default: '' },
  takedownChecklist: {
    evidenceSaved: { type: Boolean, default: false },
    stopNciiDone: { type: Boolean, default: false },
    platformReported: { type: Boolean, default: false },
    cyberPortalFiled: { type: Boolean, default: false },
    helplineContacted: { type: Boolean, default: false }
  },
  automation: {
    riskScore: { type: Number, default: 50 },
    priorityLevel: { type: String, enum: ['Critical', 'High', 'Standard'], default: 'Standard' },
    recommendedTrack: { type: String, default: '' },
    portalPacket: { type: mongoose.Schema.Types.Mixed, default: {} },
    takedownDrafts: { type: [mongoose.Schema.Types.Mixed], default: [] },
    assignedReason: { type: String, default: '' }
  },
  assignedAgentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Agent', default: null },
  notes: { type: [noteSchema], default: [] },
  submittedAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const chatSessionSchema = new mongoose.Schema({
  sessionId: { type: String, required: true, unique: true },
  language: { type: String, default: 'en' },
  status: { type: String, enum: ['waiting', 'active', 'closed'], default: 'waiting' },
  assignedByRole: { type: String, default: null },
  assignedStaffKey: { type: String, default: null },
  assignedAgentId: { type: String, default: null },
  assignedAgentName: { type: String, default: null },
  adminNotifiedAt: { type: Date, default: null },
  messages: {
    type: [
      {
        messageId: { type: String, required: true },
        sender: { type: String, enum: ['user', 'admin', 'agent', 'system'], required: true },
        senderName: { type: String, default: '' },
        text: { type: String, required: true },
        createdAt: { type: Date, default: Date.now }
      }
    ],
    default: []
  },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const visitSchema = new mongoose.Schema({
  city: { type: String, default: null },
  region: { type: String, default: null },
  visitorHash: { type: String, default: null },
  path: { type: String, default: '/' },
  createdAt: { type: Date, default: Date.now }
});

const preciseLocationSchema = new mongoose.Schema({
  latitude: { type: Number, required: true },
  longitude: { type: Number, required: true },
  accuracy: { type: Number, default: 0 },
  path: { type: String, default: '/' },
  consentConfirmed: { type: Boolean, default: true },
  purpose: { type: String, default: 'Regional Support Mapping' },
  createdAt: { type: Date, default: Date.now },
  expiresAt: {
    type: Date,
    default: () => new Date(Date.now() + 30 * 86400 * 1000),
    index: { expires: 0 }
  }
});

const revokedTokenSchema = new mongoose.Schema({
  jti: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true, index: { expires: 0 } }
});

const auditLogSchema = new mongoose.Schema({
  actorRole: { type: String, enum: ['admin', 'agent', 'user', 'system'], required: true },
  actorId: { type: String, default: 'system' },
  actorName: { type: String, default: 'System' },
  action: { type: String, required: true, index: true },
  targetType: { type: String, default: '' },
  targetId: { type: String, default: '' },
  summary: { type: String, default: '' },
  metadata: { type: mongoose.Schema.Types.Mixed, default: {} },
  createdAt: { type: Date, default: Date.now, index: true }
});

const archiveSnapshotSchema = new mongoose.Schema({
  type: { type: String, enum: ['purge_unreviewed', 'purge_all'], required: true },
  deletedCount: { type: Number, default: 0 },
  reason: { type: String, required: true },
  performedBy: { type: String, required: true },
  redactedCases: { type: [mongoose.Schema.Types.Mixed], default: [] },
  createdAt: { type: Date, default: Date.now },
  expiresAt: {
    type: Date,
    default: () => new Date(Date.now() + 30 * 86400 * 1000),
    index: { expires: 0 }
  }
});

const platformSettingsSchema = new mongoose.Schema({
  _id: { type: String, default: 'default' },
  requireHumanReviewForMinor: { type: Boolean, default: true },
  requireHumanReviewForUrgent: { type: Boolean, default: true },
  locationRetentionDays: { type: Number, default: 30 },
  autoAssignEnabled: { type: Boolean, default: true },
  updatedBy: { type: String, default: 'system' },
  updatedAt: { type: Date, default: Date.now }
});

const emailQueueSchema = new mongoose.Schema({
  dedupeKey: { type: String, required: true, unique: true, index: true },
  kind: {
    type: String,
    enum: ['victim_receipt', 'victim_status', 'admin_complaint', 'admin_chat'],
    required: true
  },
  toEmail: { type: String, required: true },
  toName: { type: String, default: '' },
  subject: { type: String, required: true },
  htmlContent: { type: String, required: true },
  textContent: { type: String, required: true },
  status: { type: String, enum: ['pending', 'sent', 'failed'], default: 'pending', index: true },
  attempts: { type: Number, default: 0 },
  lastReason: { type: String, default: '' },
  nextAttemptAt: { type: Date, default: Date.now, index: true },
  sentAt: { type: Date, default: null },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

export const UserModel = mongoose.models.User || mongoose.model('User', userSchema);
export const AgentModel = mongoose.models.Agent || mongoose.model('Agent', agentSchema);
export const AssociateModel = mongoose.models.Associate || mongoose.model('Associate', associateSchema);
export const ComplaintModel = mongoose.models.Complaint || mongoose.model('Complaint', complaintSchema);
export const ChatSessionModel = mongoose.models.ChatSession || mongoose.model('ChatSession', chatSessionSchema);
export const EmailQueueModel = mongoose.models.EmailQueue || mongoose.model('EmailQueue', emailQueueSchema);
export const VisitModel = mongoose.models.Visit || mongoose.model('Visit', visitSchema);
export const PreciseLocationModel =
  mongoose.models.PreciseLocation || mongoose.model('PreciseLocation', preciseLocationSchema);
export const RevokedTokenModel =
  mongoose.models.RevokedToken || mongoose.model('RevokedToken', revokedTokenSchema);
export const AuditLogModel = mongoose.models.AuditLog || mongoose.model('AuditLog', auditLogSchema);
export const ArchiveSnapshotModel =
  mongoose.models.ArchiveSnapshot || mongoose.model('ArchiveSnapshot', archiveSnapshotSchema);
export const PlatformSettingsModel =
  mongoose.models.PlatformSettings || mongoose.model('PlatformSettings', platformSettingsSchema);
