export type RegistrationStatus = 'pending' | 'approved' | 'rejected' | 'suspended' | 'active';

export type UserRole =
  | 'graduate'
  | 'student'
  | 'moderator'
  | 'admin'
  | 'super_admin'
  | 'finance_manager'
  | 'event_manager'
  | 'gallery_moderator'
  | 'notification_manager';

export type PaymentMethod = 'cash' | 'bank_transfer' | 'superqi' | 'zaincash';

export type PaymentEventTarget = 'scrub_night' | 'official_grad';

export type PaymentStatus = 'deposit' | 'partial' | 'completed' | 'unpaid' | 'needs_review';

export type ContentStatus = 'published' | 'draft' | 'archived';

export type ContentVisibility = 'public' | 'admin_only' | 'graduate_only';

export type GraduationOfficialStatus =
  | 'coming_soon'
  | 'date_announced'
  | 'registration_open'
  | 'details_published'
  | 'completed';

export interface Organizer {
  id: string;
  name: string;
  role: string;
  bio?: string;
  photoUrl?: string;
  instagram?: string;
}

export interface EventConfig {
  brandName: string;
  brandSubtitle: string;
  eventType: string;
  cohortYear: string; // "دفعة 2026"
  graduationYear: string; // "2027"
  institutionName: string; // "الكلية البوليتكنك القادسية — قسم تقنيات التمريض"
  collegeName?: string; // "الكلية البوليتكنك القادسية"
  departmentName?: string; // "قسم تقنيات التمريض"
  stageName?: string; // "المرحلة الثانية"
  studyType?: string; // "صباحي"
  academicYear?: string; // "2026–2027"

  // Scrub Night Config
  scrubEventName: string; // "حفلة السكراب"
  scrubPartyDate: string; // ISO string e.g. "2026-12-12T09:00:00"
  scrubPartyDateDisplay: string; // "12/12/2026"
  scrubVenue: string; // "مسرح تفاحة المصور"
  scrubPhotographer: string; // "باقر حسن"
  scrubTime: string; // "الوقت يُعلن لاحقاً" | "08:00 ص" | "09:00 ص"
  scrubPartyDressCode: string;
  scrubCountdownEnabled: boolean;
  scrubFeeIQD: number; // 35000 IQD
  scrubContributionIQD?: number; // Alias for 35000 IQD

  // Official Graduation Config
  officialGraduationTitle: string; // "حفل التخرج الرسمي"
  officialGraduationYear: string; // "2027"
  officialGraduationStatus: GraduationOfficialStatus;
  officialGraduationDate: string; // "قريباً"
  officialGradDateDisplay?: string;
  officialGraduationLocation: string; // "قريباً"
  officialGradVenue?: string;
  officialGraduationSashColor: string; // "تركوازي (وشاح التمريض)"
  officialGraduationSchedule: string;
  officialGradCountdownEnabled: boolean;
  officialGradCountdownDate?: string;
  officialGradFeeIQD: number; // 50000 IQD

  // General & Media
  instagramUrl: string;
  supportPhone?: string;
  organizers: Organizer[];
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  ticketPriceIQD: number; // Internal combined calculation value

  // Admin-Controlled Top Countdown Timer Configuration (Requirement 2)
  countdownEnabled?: boolean;
  countdownPublished?: boolean;
  countdownTarget?: 'scrub_night' | 'scrub_party' | 'official_grad' | 'custom';
  countdownTitle?: string;
  countdownDate?: string; // YYYY-MM-DD e.g. "2026-12-12"
  countdownTime?: string; // HH:mm e.g. "09:00"
  countdownTimezone?: string; // Default "Asia/Baghdad"
  countdownLocation?: string;
  countdownStyle?: 'medical_turquoise' | 'champagne_gold' | 'clinical_navy' | 'medical_glass' | 'gold_ceremonial' | 'compact';
  isScrubDateConfirmed?: boolean; // False until admin confirms exact start time/date
  isOfficialGradDateConfirmed?: boolean; // False until admin confirms official grad date
  isOfficialGradPriceConfirmed?: boolean; // False until admin sets official graduation price

  // Sponsorship & Job Info Fields
  supervisorTitle?: string;
  supervisorName?: string;
  jobWorthText?: string;
  jobCountText?: string;
  jobRightsText?: string;
  audioUrl?: string;
  aboutSiteText?: string;

  // Payment Gateway & Installment Rules Configuration
  paymentGatewayConfig?: PaymentGatewayConfig;
}

export interface PaymentGatewayConfig {
  allowStudentCashRequest: boolean;
  allowInstallments: boolean;
  minPaymentAmountIQD: number;
  electronicGatewayEnabled: boolean;
  gatewayProviderName: string;
  gatewayWebhookConfigured: boolean;
  committeePaymentInstructions: string;
}

export interface FinancialLinkRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail?: string;
  userPhone?: string;
  institutionalStudentId?: string;
  targetScrubStudentId: string;
  targetStudentNumber: number;
  targetStudentName: string;
  targetStudentSection?: string;
  note?: string;
  status: 'pending' | 'approved' | 'rejected';
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectionReason?: string;
}

export type StudioTemplateId =
  | 'turquoise_luxury'
  | 'indigo_cinematic'
  | 'portrait_grad_cap'
  | 'nurse_stethoscope'
  | 'appreciation_certificate'
  | 'congrats_2027'
  | 'instagram_story'
  | 'social_square'
  | 'photo_name_quote'
  | 'group_collage';

export interface SavedStudioDesign {
  id: string;
  userId: string;
  userName: string;
  templateId: StudioTemplateId;
  templateName: string;
  customName: string;
  customTitle: 'nurse_m' | 'nurse_f';
  customQuote: string;
  bgColor: string;
  sashStyle: 'turquoise_gold' | 'royal_navy' | 'champagne_luxury';
  showStethoscope: boolean;
  showGradCap: boolean;
  fontFamily: 'Cairo' | 'Tajawal' | 'Amiri';
  fontSize: number;
  photoScale: number;
  photoOffsetX: number;
  photoOffsetY: number;
  previewDataUrl: string;
  sashText?: string;
  isPrivate: boolean;
  createdAt: string;
}

export interface LoggedInUserAccount {
  uid: string;
  displayName: string;
  loginMethod: 'google' | 'phone' | 'email';
  email?: string;
  phoneNumber?: string;
  role: UserRole;
  createdAt: string;
  lastLoginAt: string;
  loginCount?: number;
  hasEverLoggedIn?: boolean;
}

export interface ModeratorRequest {
  id: string;
  userId: string;
  userName: string;
  userEmail?: string;
  userPhone?: string;
  note?: string;
  status: 'pending' | 'accepted' | 'rejected';
  requestedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  reviewedByName?: string;
  adminNote?: string;
}


export interface StudentAttachmentItem {
  id: string;
  title: string;
  type: 'personal_photo' | 'graduation_photo' | 'document';
  url: string;
  uploadedAt: string;
  uploadedBy: string;
  sizeBytes?: number;
}

// Permanent Scrub Party & Comprehensive Student Record (Modules 1, 2, 9, 11, 12)
export interface ScrubStudent {
  id: string; // Permanent internal ID (UUID / deterministic key)
  studentNumber: number; // Visible sequential number (ت: 1..244+)
  section?: 'شعبة 1' | 'شعبة 2' | 'شعبة 3' | 'شعبة 4' | string;
  sectionNumber?: number; // 1, 2, 3, 4
  sectionStudentNumber?: number; // 1..61 within the section
  fullName: string; // Original Arabic quadruplicate name preserved
  normalizedName: string; // Normalized Arabic name for duplicate detection
  preferredTitle: 'nurse_m' | 'nurse_f'; // 'الممرض' | 'الممرضة'
  phone?: string;
  institutionalStudentId?: string;

  // Scrub Party Financials (Kept 100% separate from Official Graduation)
  totalFeeIQD: number; // 35,000 IQD
  verifiedPaidIQD: number; // Sum of verified Scrub payments
  pendingPaidIQD: number; // Sum of pending/unverified Scrub payments
  remainingBalanceIQD: number; // Total fee - Sum of verified payments - settlementAdjustmentIQD
  settlementAdjustmentIQD?: number; // Administrative financial settlement / exemption discount
  lastPaymentDate?: string; // Most recent verified payment date
  paymentStatus: PaymentStatus; // 'unpaid' | 'deposit' | 'partial' | 'completed' | 'needs_review'

  // Official Graduation Party Financials (Kept 100% separate from Scrub Party)
  officialTotalFeeIQD?: number; // Default 50,000 IQD (or eventConfig.officialGradFeeIQD)
  officialGradTotalFeeIQD?: number; // Alias
  officialVerifiedPaidIQD?: number; // Sum of verified Official Grad payments
  officialGradPaidIQD?: number; // Alias
  officialPendingPaidIQD?: number;
  officialRemainingBalanceIQD?: number;
  officialGradRemainingIQD?: number; // Alias
  officialPaymentStatus?: PaymentStatus;
  officialLastPaymentDate?: string;

  // Module 11: Complete Student Profile — 1. Personal Data
  tripleName?: string; // الاسم الثلاثي
  surname?: string; // اللقب
  avatarUrl?: string; // صورة الطالب الشخصية
  graduationPhotoUrl?: string; // صورة التخرج
  gender?: 'male' | 'female' | ''; // الجنس (اختياري)
  birthDate?: string; // تاريخ الميلاد (اختياري)
  telegramChatId?: string; // معرف Telegram Chat ID
  telegramUsername?: string; // اسم المستخدم في Telegram (@username)
  governorate?: string; // المحافظة
  addressArea?: string; // المنطقة أو السكن
  adminNotes?: string; // ملاحظات إدارية
  committeeNotes?: string; // ملاحظات خاصة باللجنة

  // Module 11: Complete Student Profile — 2. Academic Data
  academicStage?: string; // المرحلة الدراسية (المرحلة الثانية)
  departmentName?: string; // القسم (قسم تقنيات التمريض)
  studyType?: string; // نوع الدراسة (صباحي)
  graduationYear?: string; // سنة التخرج: 2027
  academicStatus?: 'مستمر' | 'خريج' | 'مؤجل' | string; // حالة الطالب
  graduationEligibility?: 'مؤهل للتخرج' | 'مؤجل' | 'قيد المراجعة' | string;

  // Module 11: Complete Student Profile — 3. Graduation & Sash Supplies Data
  scrubPartySubscribed?: boolean; // حالة الاشتراك بحفلة السكراب
  participatingScrubParty?: boolean;
  officialPartySubscribed?: boolean; // حالة الاشتراك بالحفلة الرسمية
  participatingOfficialGrad?: boolean;
  sashColor?: string; // لون الوشاح
  sashPrintedName?: string; // الاسم المطلوب طباعته على الوشاح
  sashText?: string; // النص المكتوب على الوشاح
  sashSize?: 'S' | 'M' | 'L' | 'XL' | 'XXL' | 'قياسي' | string; // مقاس الوشاح إن لزم
  sashDeliveryStatus?: 'لم يستلم' | 'تم الاستلام' | 'قيد التجهيز'; // حالة استلام الوشاح
  suppliesDeliveryStatus?: 'لم يستلم' | 'تم الاستلام' | 'استلام جزئي'; // حالة استلام مستلزمات التخرج
  gownAndSashStatus?: 'غير مجهز' | 'قيد التجهيز' | 'جاهز للاستلام' | 'تم التسليم' | string;
  equipmentNotes?: string; // ملاحظات خاصة بالتجهيزات

  // Module 11: Complete Student Profile — 5 & 6. Communication, Notifications & Files
  telegramLinked?: boolean;
  telegramSubStatus?: 'active' | 'unsubscribed' | 'blocked_by_user';
  telegramSubscribedAt?: string;
  telegramNotificationsEnabled?: boolean;
  notificationsEnabled?: boolean;
  lastNotificationSentAt?: string;
  lastNotificationTitle?: string;
  attachments?: StudentAttachmentItem[];

  // Module 12: New Student Tracking
  addedBy?: string;
  addedByUid?: string;
  initialPaidOnAddIQD?: number;

  status: 'active' | 'archived'; // Soft-deletion / archival status
  isLinkedToAccount: boolean; // False initially unless verified by admin
  linkedUserId?: string; // Authenticated user UID or Graduate ID
  linkedUserEmail?: string;
  linkedUserName?: string;
  linkedAt?: string;
  linkedBy?: string;
  needsReview?: boolean; // True if similar existing record or ambiguous old payment flagged for review
  reviewNote?: string;
  potentialMatchId?: string;
  potentialMatchName?: string;
  matchStatus?: 'confirmed' | 'needs_review' | 'unmatched';
  matchedOldPaymentName?: string;
  pendingReviewAmountIQD?: number;
  ambiguousGroupKey?: string;
  notes?: string;
  createdAt: string;
  updatedAt?: string;
  archivedAt?: string;
  archivedBy?: string;
  archiveBatchId?: string;
}

export interface PaymentEditLogItem {
  editedAt: string;
  editedBy: string;
  editedByUid?: string;
  previousAmountIQD: number;
  newAmountIQD: number;
  previousDate?: string;
  newDate?: string;
  reason?: string;
}

// Individual Payment Record for a Student (Supports 4+ independent installments & unlimited future installments)
export interface StudentPayment {
  id: string; // Permanent payment ID
  studentId: string; // Permanent internal ScrubStudent.id
  studentNumber: number; // Visible number at time of payment
  studentName: string; // Arabic student name
  linkedUserId?: string; // Synced if student is linked to an authenticated account
  eventTarget?: PaymentEventTarget; // 'scrub_night' (default) or 'official_grad'
  installmentNumber?: number; // 1 = الدفعة الأولى, 2 = الدفعة الثانية, 3 = الدفعة الثالثة, 4 = الدفعة الرابعة, etc.
  amountIQD: number;
  paymentType: 'initial_deposit' | 'installment' | 'final_settlement';
  paymentMethod: PaymentMethod;
  receiptNumber: string;
  referenceCode: string;
  idempotencyKey?: string; // Prevents duplicate payment creation on double clicks
  submittedByStudent?: boolean; // True when initiated by student via dashboard
  gatewayProvider?: 'cash_committee' | 'zaincash' | 'qicard' | 'switch_iraq';
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  notes?: string;
  isVerified: boolean; // Only verified payments affect confirmed balance
  verificationStatus: 'verified' | 'pending' | 'voided';
  recordedBy: string;
  recordedByUid?: string;
  verifiedBy?: string;
  verifiedAt?: string;
  voidReason?: string;
  voidedBy?: string;
  voidedAt?: string;
  editHistory?: PaymentEditLogItem[];
  createdAt: string;
  updatedAt?: string;
}

export interface Graduate {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  studentId?: string;
  role: UserRole;
  status: RegistrationStatus;
  preferredTitle?: 'nurse_m' | 'nurse_f'; // 'الممرض' | 'الممرضة'
  displayTitle?: string; // e.g. "الممرض أحمد جاسم"
  cohortLabel?: string; // "دفعة 2026 | التخرج 2027"
  linkedScrubStudentId?: string; // Linked ScrubStudent permanent ID

  // Scrub Night Specific Dues
  scrubDueIQD: number;
  scrubPaidIQD: number;
  scrubBalanceIQD: number;
  scrubStatus?: PaymentStatus;

  // Official Graduation Specific Dues
  gradDueIQD: number;
  gradPaidIQD: number;
  gradBalanceIQD: number;
  gradStatus?: PaymentStatus;

  // Combined Totals
  totalDueIQD: number;
  totalPaidIQD: number;
  remainingBalanceIQD: number;

  isAdvanceLinked?: boolean;
  avatarUrl?: string;
  notes?: string;
  createdAt: string;
  approvedAt?: string;
  approvedBy?: string;
}

export interface PaymentTransaction {
  id: string;
  receiptNumber: string;
  graduateId: string;
  graduateName: string;
  eventTarget: PaymentEventTarget; // 'scrub_night' or 'official_grad'
  amountIQD: number;
  paymentStatus?: 'deposit' | 'partial' | 'completed';
  matchingPhone?: string; // for advance cash match
  matchingStudentId?: string; // for advance cash match
  studentPhone?: string; // alias for matchingPhone
  studentId?: string; // alias for matchingStudentId
  studentName?: string;
  userId?: string;
  isLinked?: boolean;
  date: string; // YYYY-MM-DD
  time: string;
  method: PaymentMethod;
  notes?: string;
  recordedBy: string;
  isVerified: boolean;
  referenceCode: string;
}

export type AnnouncementAudienceType =
  | 'general'
  | 'students'
  | 'supervisors'
  | 'specific_supervisors';
export type AnnouncementPublishStatus = 'published' | 'draft' | 'archived';

export interface Announcement {
  id: string;
  title: string;
  description?: string;
  content?: string;
  imageUrl?: string;
  linkUrl?: string;
  publishedAt?: string;
  date?: string;
  publishDate?: string; // YYYY-MM-DD
  publishTime?: string; // HH:mm
  author?: string;
  publishedBy?: string;
  publisherName?: string; // اسم الناشر
  publisherUid?: string;
  isImportant?: boolean;
  status: ContentStatus; // 'published' | 'draft' | 'archived'
  audienceType?: AnnouncementAudienceType;
  targetSupervisorChatIds?: string[];
  visibility?: ContentVisibility;
  displayOrder?: number;
  expiresAt?: string;
  category?: 'urgent' | 'general' | 'scrub_night' | 'official_grad';
  targetGraduateId?: string;
  readBy?: string[]; // User UIDs who marked this announcement as read
  telegramDispatched?: boolean;
  telegramSentCount?: number;
  telegramFailedCount?: number;
  telegramDispatchedAt?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface ContentBlock {
  id: string;
  title: string;
  description: string;
  contentType: 'announcement' | 'info_card' | 'image' | 'link' | 'schedule_item' | 'instruction';
  visibility: 'public' | 'admin_only' | 'graduate_only';
  status: ContentStatus;
  order: number;
  imageUrl?: string;
  linkUrl?: string;
}

export interface MediaItem {
  id: string;
  title: string;
  category: 'scrub_night' | 'official_grad' | 'team' | 'posters' | 'memories';
  album?: string;
  url: string;
  caption?: string;
  uploadedAt: string;
  isPublic: boolean;
  status?: 'approved' | 'pending' | 'rejected';
  submittedByGraduateId?: string;
  submittedByGraduateName?: string;
  taggedGraduateName?: string;
  sizeMb?: number;
}

export interface GraduatePrivateMedia {
  id: string;
  graduateId: string;
  title: string;
  url: string;
  uploadedAt: string;
  sizeBytes: number;
}

export interface AuditLogEntry {
  id: string;
  action: string;
  performedBy: string;
  actorUid?: string;
  actorEmail?: string;
  actorRole?: string;
  details: string;
  timestamp: string;
  isoTimestamp?: string;
  affectedCount?: number;
  reason?: string;
  eventTarget?: PaymentEventTarget;
  amountIQD?: number;
  studentId?: string;
  studentName?: string;
  previousValue?: string;
  newValue?: string;
  operationCategory?:
    | 'payment_added'
    | 'payment_edited'
    | 'payment_deleted'
    | 'student_added'
    | 'student_edited'
    | 'student_deleted'
    | 'announcement_published'
    | 'announcement_edited'
    | 'announcement_deleted'
    | 'supervisor_action'
    | 'telegram_notification'
    | 'telegram_linked'
    | 'general';
  entityType?:
    | 'scrub_student'
    | 'student_payment'
    | 'graduate'
    | 'payment'
    | 'config'
    | 'announcement'
    | 'security'
    | 'telegram'
    | 'telegram_subscription'
    | 'supervisor';
}

export interface UserSession {
  user: Graduate | null;
  isAdmin: boolean;
  isModerator?: boolean;
  isAuthenticated: boolean;
}

export type SongCategory =
  | 'graduation'
  | 'party'
  | 'calm'
  | 'energetic'
  | 'nasheed';

export type SongStorageType =
  | 'firebase_storage'
  | 'firestore_chunks'
  | 'external_url'
  | 'local_indexeddb';

export interface GraduationSong {
  id: string;
  title: string;
  artist: string; // 'اسم غير معروف' if not available
  durationSeconds: number;
  durationFormatted: string; // e.g. '03:45'
  category: SongCategory;
  audioUrl: string; // Direct URL, Firebase Storage URL, 'firestore://<id>', or 'idb://<id>'
  storagePath?: string;
  storageType: SongStorageType;
  chunkCount?: number;
  coverUrl?: string;
  mimeType: string;
  fileSizeBytes: number;
  allowDownload: boolean;
  keywords: string[];
  sortOrder: number;
  createdAt: string;
  updatedAt?: string;
  uploadedBy?: string;
}

export interface SupervisorPermissions {
  view_payments_list: boolean;        // مشاهدة قائمة الدفعات والتفاصيل المالية
  view_financial_receipts: boolean;   // مشاهدة الوصولات المالية
  analyze_receipts: boolean;          // تحليل الوصولات
  record_manual_payment: boolean;     // تسجيل دفعة يدوية
  edit_financial_amounts: boolean;    // تعديل المبالغ
  approve_reject_payments: boolean;   // الموافقة على الدفعات أو رفضها
  manage_students: boolean;           // إدارة الطلاب
  manage_financial_settings: boolean; // إدارة الإعدادات المالية
  add_payment?: boolean;
  edit_payment?: boolean;
}

export type ReceiptAiClassification =
  | 'البيانات متطابقة مبدئياً'
  | 'المبلغ غير متطابق'
  | 'رقم العملية مكرر'
  | 'بيانات المستلم غير واضحة'
  | 'الصورة غير واضحة'
  | 'يحتاج إلى مراجعة المشرف';

export interface ReceiptAiAnalysisResult {
  analyzedAt: string;
  analyzedByEngine: 'gemini_ai' | 'local_heuristic_fallback';
  classification: ReceiptAiClassification;
  extractedAmountIQD: number | null;
  extractedDateTime: string | null;
  extractedReferenceNumber: string | null;
  extractedSenderName: string | null;
  extractedRecipientInfo: string | null;
  recipientCardMatched: boolean;
  extractedStatus: string | null;
  isImageClear: boolean;
  amountMatchesSubmitted: boolean;
  isDuplicateReference: boolean;
  isDuplicateImageHash: boolean;
  discrepancies: string[];
  summaryArabic: string;
  requiresHumanSupervisorReview: boolean;
}

export interface PaymentReceiptSubmission {
  id: string;
  studentId: string; // ScrubStudent.id or 'unconfirmed_identity'
  studentNumber?: number;
  studentName: string; // Selected official student name
  submittedRawName: string; // Name typed/confirmed by student
  identityConfirmed: boolean;
  submitterUid?: string;
  submitterEmail?: string;
  eventTarget: PaymentEventTarget;
  paymentChannel: 'superqi';
  recipientCardNumber: string; // '6132013829'
  amountIQD: number;
  transactionReference?: string;
  transactionDate?: string;
  notes?: string;
  vaultReceiptId: string; // Reference to /private_receipt_vault/{vaultReceiptId}
  imageMimeType: string;
  imageSizeBytes: number;
  imageSha256: string;
  status: 'pending_review' | 'approved' | 'rejected';
  idempotencyKey: string;
  approvedPaymentId?: string;
  reviewedByUid?: string;
  reviewedByName?: string;
  reviewedAt?: string;
  reviewNote?: string;
  rejectionReason?: string;
  analysisConsent?: boolean;
  aiAnalysis?: ReceiptAiAnalysisResult;
  createdAt: string;
  updatedAt?: string;
}

export interface PrivateReceiptVaultItem {
  id: string;
  submissionId: string;
  studentId: string;
  submitterUid?: string;
  encryptedPayload: string;
  mimeType: string;
  imageSha256: string;
  createdAt: string;
}

export interface FinancialSettlementRecord {
  id: string;
  studentId: string;
  studentNumber: number;
  studentName: string;
  previousTotalFeeIQD: number;
  newTotalFeeIQD: number;
  previousPaidIQD: number;
  newPaidIQD: number;
  previousRemainingIQD: number;
  newRemainingIQD: number;
  settlementDeltaIQD: number; // Positive = discount/exemption reducing remaining balance
  reason: string;
  performedBy: string;
  performedByUid: string;
  performedByEmail?: string;
  createdAt: string;
}

// ============================================================================
// MODULE 1 & 9: Smart Bulk Student Import Types
// ============================================================================
export type BulkImportRowDecision =
  | 'update_existing'
  | 'add_new'
  | 'skip';

export interface BulkStudentParsedRow {
  rowIndex: number;
  rawLine: string;
  assignedSerialNumber: number;
  extractedName: string;
  normalizedName: string;
  paidAmountIQD: number;
  totalFeeIQD: number;
  remainingAmountIQD: number;
  extractedNotes: string;
  calculatedStatus: 'completed' | 'partial' | 'unpaid' | 'needs_review';
  calculatedStatusArabic: 'مكتمل' | 'مدفوع جزئياً' | 'غير مدفوع' | 'يحتاج مراجعة';
  matchType: 'none' | 'exact_existing' | 'similar_existing' | 'duplicate_in_batch';
  matchedExistingStudent?: {
    id: string;
    studentNumber: number;
    fullName: string;
    currentPaidIQD: number;
    section?: string;
  };
  similarCandidates: Array<{
    id: string;
    studentNumber: number;
    fullName: string;
    currentPaidIQD: number;
    section?: string;
    similarityReason: string;
  }>;
  warningMessage?: string;
  adminDecision: BulkImportRowDecision;
  selectedTargetStudentId?: string;
}

export interface BulkStudentParseErrorLine {
  lineNumber: number;
  rawLine: string;
  reason: string;
}

// ============================================================================
// MODULE 3: Telegram Bot Integration Types
// ============================================================================
export type TelegramSubscriberCategory = 'public' | 'student' | 'supervisor' | 'admin';

export interface TelegramSubscriptionRecord {
  id: string; // chatId or userId
  chatId: string; // Telegram chat_id string (or pending invite key before /start)
  telegramUsername?: string;
  telegramFirstName?: string;
  userId: string; // Linked website user UID or student ID
  studentId?: string; // Linked ScrubStudent.id if student
  studentNumber?: number;
  fullName: string; // Verified name on platform
  category?: TelegramSubscriberCategory; // 'public' | 'student' | 'supervisor' | 'admin'
  role?: TelegramSubscriberCategory; // 'public' | 'student' | 'supervisor' | 'admin'
  isVerifiedRole?: boolean; // True ONLY when linked via website account deep-link or verified by Admin
  roleVerifiedByAdmin?: boolean; // True ONLY when verified by Admin or trusted supervisor account
  autoSubscribedViaStart?: boolean; // True when auto-registered via /start without account link
  welcomeSentAt?: string; // Tracks when welcome message was last sent to avoid repeating on every webhook update
  status: 'active' | 'unsubscribed' | 'blocked_by_user' | 'pending_start' | 'suspended';
  notificationsEnabled?: boolean;
  canViewFinancialDetails?: boolean;
  canEditPayments?: boolean;
  supervisorInviteToken?: string;
  supervisorInviteLink?: string;
  lastActivityAt?: string;
  linkedAt: string;
  updatedAt?: string;
  lastNotificationSentAt?: string;
  lastNotificationTitle?: string;
  deliverySuccessCount?: number;
  deliveryFailureCount?: number;
}

export interface TelegramLinkCodeRecord {
  code: string; // Single-use expiring token e.g. LINK_... or NUR-...
  userId: string;
  userName?: string;
  studentId?: string;
  studentNumber?: number;
  fullName?: string;
  category?: TelegramSubscriberCategory;
  role?: TelegramSubscriberCategory;
  userRole?: TelegramSubscriberCategory;
  deepLinkUrl?: string;
  createdAt: string;
  expiresAt: string;
  used?: boolean;
  isUsed?: boolean;
  usedByChatId?: string;
  usedAt?: string;
}

export interface NotificationDeliveryLog {
  id: string;
  idempotencyKey: string;
  title: string;
  message?: string;
  messageText?: string;
  targetSegment?: 'all' | 'students' | 'supervisors' | 'admins' | 'single_student';
  targetScope?: 'all' | 'students' | 'supervisors' | 'admins' | 'single_student' | string;
  targetAudience?: 'all' | 'students' | 'supervisors' | 'specific_supervisors' | 'admins' | 'individual' | string;
  targetStudentId?: string;
  targetStudentName?: string;
  targetUserId?: string;
  announcementId?: string;
  relatedAnnouncementId?: string;
  totalTargeted?: number;
  totalTargets?: number;
  sentCount: number;
  failedCount: number;
  blockedCount?: number;
  successfulChatIds?: string[];
  failedChatIds?: string[];
  linkUrl?: string;
  imageUrl?: string;
  retryCount?: number;
  lastRetriedAt?: string;
  isAutomaticEvent?: boolean;
  status?: 'completed' | 'partial' | 'failed';
  errorDetails?: string;
  sentBy?: string;
  sentByName?: string;
  sentByUid?: string;
  createdAt: string;
}

export interface FinancialReportStudentItem {
  paymentId: string;
  studentId: string;
  studentNumber?: number;
  studentName: string;
  section?: string;
  previousPaidIQD: number;
  addedAmountIQD: number;
  newTotalPaidIQD: number;
  remainingBalanceIQD: number;
  paymentStatusArabic: string;
  partyNameArabic: string;
  eventTarget: PaymentEventTarget;
  paymentDate: string;
  paymentMethodArabic: string;
  recordedBy: string;
  notes?: string;
}

export interface FinancialReportSupervisorRecipient {
  subscriptionId: string;
  chatId: string;
  supervisorName: string;
  telegramUsername?: string;
  canViewFinancialDetails: boolean;
}

export interface FinancialReportTelegramLog {
  id: string;
  periodLabel: string;
  reportMode: 'detailed' | 'summary_only';
  operationsCount: number;
  totalAddedIQD: number;
  sentCount: number;
  failedCount: number;
  recipientNames: string[];
  sentBy: string;
  createdAt: string;
}

export interface BulkPaymentAdditionRow {
  rowIndex: number;
  inputName: string;
  amountIQD: number;
  eventTarget: PaymentEventTarget;
  paymentMethod: PaymentMethod;
  paymentDate: string;
  notes?: string;
  matchedStudent?: ScrubStudent;
  matchStatus: 'matched' | 'not_found' | 'exceeds_fee' | 'invalid_amount';
  previousPaidIQD: number;
  newTotalPaidIQD: number;
  remainingBalanceIQD: number;
  warningText?: string;
  selected: boolean;
}




