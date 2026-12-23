import {OFFICIAL_244_ROSTER} from '../services/officialRosterData';
import {balance} from '../platform/ledger';
import {approveOnce} from '../platform/transaction';
import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useRef,
  useCallback,
} from 'react';
import {
  EventConfig,
  Graduate,
  PaymentTransaction,
  Announcement,
  MediaItem,
  AuditLogEntry,
  PaymentMethod,
  PaymentEventTarget,
  PaymentStatus,
  ScrubStudent,
  StudentPayment,
  UserRole,
  LoggedInUserAccount,
  ModeratorRequest,
  FinancialLinkRequest,
  SavedStudioDesign,
  SupervisorPermissions,
  PaymentReceiptSubmission,
  ReceiptAiAnalysisResult,
  FinancialSettlementRecord,
  BulkStudentParsedRow,
  TelegramSubscriptionRecord,
  TelegramLinkCodeRecord,
  NotificationDeliveryLog,
  AnnouncementAudienceType,
  AnnouncementPublishStatus,
  FinancialReportStudentItem,
  FinancialReportTelegramLog,
  BulkPaymentAdditionRow,
} from '../types';
import {
  DEFAULT_CONFIG,
  LocalStorageManager,
  calculatePaymentStatus,
} from '../services/storage';
import {
  auth,
  db,
  googleProvider,
  browserPopupRedirectResolver,
  isFirebaseConfigured,
  mapFirebaseAuthErrorToArabic,
  signInWithGoogleDirectOAuth,

  clearPersistedVerifiedAuthUser,
  registerWithEmailPassword,
  signInWithEmailPassword,
  sendFirebasePasswordReset,
  testFirestoreConnection,
  submitRegistrationRequest,
  getStudentRegistrationRequest,
  getAllRegistrationRequests,
  approveStudentRequest,
  rejectStudentRequest,
  getGraduateDoc,
  isUserAdmin,
  resolveUserAdminRole,
  recordLoggedInUserAccount,
  updateLoggedInUserDisplayName,
  getAllLoggedInUserAccounts,
  getLocalLoggedInUsers,
  RegistrationRequestDoc,
  BOOTSTRAP_ADMIN_EMAIL,
  BOOTSTRAP_ADMIN_PHONE,
  submitModeratorRequest as fbSubmitModeratorRequest,
  getMyModeratorRequest,
  getAllModeratorRequests,
  approveModeratorRequest as fbApproveModeratorRequest,
  rejectModeratorRequest as fbRejectModeratorRequest,
  fbPromoteUserToModerator,
  fbRevokeModeratorRole,
  getAllSupervisors,
  SupervisorRecord,
  getLocalModeratorRequests,
} from '../services/firebase';
import { sendAppNotification } from '../services/notificationService';
import {
  ScrubStudentStorage,
  importOfficial46ScrubStudents,
  recalculateStudentFinancials,
  normalizeArabicName,
  checkNameSimilarity,
  getNextSequentialStudentNumber,
  recordSystemAuditLog,
  isSuperAdminUser,
  canManageFinances as checkCanManageFinances,
  ImportReport,
  reconcileAndImportSubmitted46Names,
  getSavedReconciliation46Report,
  Reconciliation46Report,
  executeSmartBulkStudentImport,
  executeBulkPaymentAdditions,
} from '../services/studentManagement';
import {
  TelegramAndAnnouncementsStorage,
  normalizeAnnouncement,
  createOrUpdateAnnouncement,
  deleteAnnouncementRecord,
  markAnnouncementAsReadByUser,
  generateTelegramLinkCode,
  linkTelegramChatToAccount,
  updateTelegramSubscriptionStatus,
  dispatchTelegramNotification,
  syncAutoTelegramSubscribersFromServer,
  verifyTelegramSubscriberSupervisorRole,
  retryFailedTelegramNotification,
  triggerAutomaticEventTelegramNotification,
  createTelegramSupervisorInviteByUsername,
  updateTelegramSupervisorPermissionsAndStatus,
  sendFinancialOperationsReportToSupervisors,
} from '../services/telegramAndAnnouncementsService';
import {
  recordWebsiteVisitOncePerSession,
  subscribeToSiteAnalytics,
  getCachedSiteAnalytics,
  fetchSiteAnalyticsSnapshot,
  ComputedSiteAnalytics,
} from '../services/visitorAnalyticsService';
import {
  DEFAULT_SUPER_ADMIN_PERMISSIONS,
  DEFAULT_MODERATOR_PERMISSIONS,
  NO_SUPERVISOR_PERMISSIONS,
  getSavedSupervisorPermissionsMap,
  normalizePermissionsObject,
  updateSupervisorPermissionsBySiteManager,
  getLocalReceiptSubmissions,
  saveLocalReceiptSubmissions,
  subscribeToReceiptSubmissions,
  submitSuperQiReceiptRequest,
  getLocalFinancialSettlements,
  saveLocalFinancialSettlements,
  subscribeToFinancialSettlements,
  loadAuthorizedReceiptBlobUrl,
  analyzeReceiptImageWithAI,
} from '../services/superQiReceiptService';
import {
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut as fbSignOut,
  onAuthStateChanged,
  User as FirebaseUser,
} from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot, query, where, runTransaction,
  setDoc,
  updateDoc,
  writeBatch,
} from 'firebase/firestore';

export type PageRoute =
  | 'home'
  | 'community'
  | 'assistant'
  | 'events'
  | 'scrub_night'
  | 'official_grad'
  | 'payments'
  | 'music'
  | 'gallery'
  | 'announcements'
  | 'team'
  | 'login'
  | 'register'
  | 'graduate_dashboard'
  | 'graduation_studio'
  | 'ai_trends_studio'
  | 'admin_dashboard';

interface AppContextType {
  currentPage: PageRoute;
  navigateTo: (page: PageRoute) => void;
  currentUser: Graduate | null;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  isModerator: boolean;
  canManageFinances: boolean;
  canManageContent: boolean;
  eventConfig: EventConfig;
  graduates: Graduate[];
  payments: PaymentTransaction[];
  announcements: Announcement[];
  media: MediaItem[];
  auditLogs: AuditLogEntry[];
  activeReceipt: PaymentTransaction | null;
  openReceipt: (transaction: PaymentTransaction) => void;
  closeReceipt: () => void;

  // Scrub Party Student Management System (46+ Roster & Financial Ledger)
  scrubStudents: ScrubStudent[];
  studentPayments: StudentPayment[];
  importOfficial46List: () => Promise<ImportReport>;
  reconciliation46Report: Reconciliation46Report | null;
  runReconcile46SubmittedNames: () => Promise<Reconciliation46Report>;
  siteAnalytics: ComputedSiteAnalytics;
  refreshSiteAnalytics: () => Promise<void>;
  importCustomStudentsList: (
    entries: Array<{
      fullName: string;
      preferredTitle?: 'nurse_m' | 'nurse_f';
      initialDepositIQD?: number;
      totalFeeIQD?: number;
      phone?: string;
      institutionalStudentId?: string;
      notes?: string;
    }>
  ) => Promise<ImportReport>;
  addScrubStudent: (data: {
    fullName: string;
    preferredTitle: 'nurse_m' | 'nurse_f';
    initialDepositIQD?: number;
    totalFeeIQD?: number;
    phone?: string;
    institutionalStudentId?: string;
    notes?: string;
    isDepositVerified?: boolean;
  }) => Promise<{
    success: boolean;
    message: string;
    student?: ScrubStudent;
    flaggedForReview?: boolean;
  }>;
  updateScrubStudent: (
    studentId: string,
    updates: {
      fullName?: string;
      preferredTitle?: 'nurse_m' | 'nurse_f';
      totalFeeIQD?: number;
      phone?: string;
      institutionalStudentId?: string;
      notes?: string;
    }
  ) => Promise<{ success: boolean; message: string }>;
  archiveSingleScrubStudent: (
    studentId: string,
    reason?: string
  ) => Promise<{ success: boolean; message: string }>;
  restoreSingleScrubStudent: (
    studentId: string
  ) => Promise<{ success: boolean; message: string }>;
  deleteEntireStudentListSuperAdmin: (
    confirmationPhrase: string
  ) => Promise<{ success: boolean; message: string; archivedCount?: number }>;
  restoreEntireStudentListSuperAdmin: () => Promise<{
    success: boolean;
    message: string;
    restoredCount?: number;
  }>;
  addStudentPayment: (params: {
    studentId: string;
    amountIQD: number;
    paymentMethod: PaymentMethod;
    paymentType?: 'initial_deposit' | 'installment' | 'final_settlement';
    eventTarget?: PaymentEventTarget;
    installmentNumber?: number;
    date?: string;
    receiptNumber?: string;
    notes?: string;
    isVerified?: boolean;
    adminConfirmExceedFee?: boolean;
  }) => Promise<{
    success: boolean;
    message: string;
    payment?: StudentPayment;
  }>;
  editStudentPayment: (params: {
    paymentId: string;
    amountIQD: number;
    date: string;
    paymentMethod: PaymentMethod;
    installmentNumber?: number;
    receiptNumber?: string;
    notes?: string;
    reason?: string;
  }) => Promise<{
    success: boolean;
    message: string;
  }>;
  verifyStudentPayment: (
    paymentId: string,
    verified: boolean
  ) => Promise<{ success: boolean; message: string }>;
  voidStudentPayment: (
    paymentId: string,
    reason: string
  ) => Promise<{ success: boolean; message: string }>;
  executeBulkStudentImport: (
    confirmedRows: BulkStudentParsedRow[]
  ) => Promise<{
    success: boolean;
    message: string;
    addedCount: number;
    updatedCount: number;
    skippedCount: number;
    paymentsRecordedCount: number;
    totalAddedAmountIQD: number;
  }>;
  updateCompleteStudentProfile: (
    studentId: string,
    updates: Partial<ScrubStudent>
  ) => Promise<{ success: boolean; message: string; student?: ScrubStudent }>;
  linkStudentToAccount: (
    studentId: string,
    targetUser: {
      userId: string;
      email: string;
      fullName: string;
      phone?: string;
    }
  ) => Promise<{ success: boolean; message: string }>;
  unlinkStudentFromAccount: (
    studentId: string
  ) => Promise<{ success: boolean; message: string }>;
  resolveStudentReviewFlag: (
    studentId: string,
    resolutionNote?: string
  ) => Promise<{ success: boolean; message: string }>;
  confirmStudentReviewDeposit: (
    studentId: string
  ) => Promise<{ success: boolean; message: string }>;
  changeStudentPaymentStatusManual: (
    studentId: string,
    targetStatus: PaymentStatus,
    note?: string
  ) => Promise<{ success: boolean; message: string }>;

  // Firebase Auth & Workflow
  isFirebaseConfigured: boolean;
  firebaseUser: any | null;
  firebaseAuthLoading: boolean;
  googleAuthError?: string | null;
  clearGoogleAuthError?: () => void;
  signInWithGoogle: () => Promise<{ success: boolean; message?: string }>;
  signInWithGoogleRedirect: () => Promise<{ success: boolean; message?: string }>;
  registerWithEmail: (params: {
    fullName: string;
    email: string;
    password: string;
  }) => Promise<{ success: boolean; message: string }>;
  loginWithEmail: (params: {
    email: string;
    password: string;
  }) => Promise<{ success: boolean; message: string }>;
  resetPassword: (email: string) => Promise<{ success: boolean; message: string }>;
  signOutFirebase: () => Promise<void>;
  loggedInUsers: LoggedInUserAccount[];
  refreshLoggedInUsers: () => Promise<void>;
  updateMyDisplayName: (
    displayName: string
  ) => Promise<{ success: boolean; message: string }>;
  myRegistrationRequest: any | null;
  pendingRegistrationRequests: any[];
  submitStudentRegistration: (data: {
    fullName: string;
    preferredTitle: 'nurse_m' | 'nurse_f';
    studentId?: string;
    phoneNumber: string;
  }) => Promise<{ success: boolean; message: string }>;
  approveStudentRegistration: (
    request: any
  ) => Promise<{ success: boolean; message: string; graduate?: Graduate }>;
  rejectStudentRegistration: (
    userId: string,
    reason: string
  ) => Promise<{ success: boolean; message: string }>;
  refreshPendingRequests: () => Promise<void>;
  moderatorRequests: ModeratorRequest[];
  myModeratorRequest: ModeratorRequest | null;
  submitModeratorRequest: (data: {
    userName: string;
    note?: string;
    userEmail?: string;
    userPhone?: string;
  }) => Promise<{ success: boolean; notice: string }>;
  approveModeratorRequest: (
    requestId: string
  ) => Promise<{ success: boolean; notice: string }>;
  rejectModeratorRequest: (
    requestId: string,
    reason?: string
  ) => Promise<{ success: boolean; notice: string }>;
  promoteUserToModerator: (targetUser: {
    uid: string;
    displayName: string;
    email?: string;
  }) => Promise<{ success: boolean; notice: string }>;
  revokeModeratorRole: (
    targetUserId: string
  ) => Promise<{ success: boolean; notice: string }>;
  supervisors: SupervisorRecord[];
  refreshSupervisors: () => Promise<void>;
  refreshModeratorRequests: () => Promise<void>;

  // Legacy/Local methods for testing
  login: (
    emailOrPhone: string
  ) => { success: boolean; message: string; user?: Graduate };
  loginWithPhoneOtp: (
    phone: string,
    otpCode: string
  ) => { success: boolean; message: string; user?: Graduate };
  logout: () => Promise<void> | void;
  registerGraduate: (data: {
    fullName: string;
    email: string;
    phone: string;
    studentId?: string;
    preferredTitle?: 'nurse_m' | 'nurse_f';
    notes?: string;
  }) => { success: boolean; message: string; linkedAdvanceNotice?: string };
  // Admin & Moderator Operations
  updateEventConfig: (updates: Partial<EventConfig>) => void;
  addGraduateManually: (newGrad: Graduate) => void;
  deleteGraduate: (graduateId: string) => void;
  approveGraduate: (graduateId: string) => void;
  rejectGraduate: (graduateId: string) => void;
  suspendGraduate: (graduateId: string) => void;
  updateGraduateRole: (graduateId: string, newRole: UserRole) => void;
  recordPayment: (params: {
    graduateId: string;
    amountIQD: number;
    eventTarget: PaymentEventTarget;
    method: PaymentMethod;
    paymentStatus?: 'deposit' | 'partial' | 'completed';
    matchingPhone?: string;
    matchingStudentId?: string;
    notes?: string;
  }) => { success: boolean; message: string; receipt?: PaymentTransaction };
  addAnnouncement: (ann: Omit<Announcement, 'id' | 'publishedAt'>) => void;
  updateAnnouncement: (id: string, updates: Partial<Announcement>) => void;
  deleteAnnouncement: (id: string) => void;
  addMedia: (item: Omit<MediaItem, 'id' | 'uploadedAt'>) => void;
  deleteMedia: (id: string) => void;
  approveMedia: (id: string) => void;
  rejectMedia: (id: string) => void;
  submitGraduateMedia: (item: {
    title: string;
    url: string;
    album?: string;
    category: MediaItem['category'];
  }) => {
    success: boolean;
    message: string;
  };

  // Financial Record Link Requests ("العثور على سجلي المالي")
  financialLinkRequests: FinancialLinkRequest[];
  submitFinancialLinkRequest: (params: {
    targetScrubStudentId: string;
    phone?: string;
    institutionalStudentId?: string;
    note?: string;
  }) => Promise<{ success: boolean; message: string }>;
  approveFinancialLinkRequest: (
    requestId: string
  ) => Promise<{ success: boolean; message: string }>;
  rejectFinancialLinkRequest: (
    requestId: string,
    reason?: string
  ) => Promise<{ success: boolean; message: string }>;

  // Student-Initiated Payment Request ("تسديد المبلغ")
  submitStudentPaymentRequest: (params: {
    amountIQD: number;
    paymentMethod: PaymentMethod;
    gatewayProvider?: 'cash_committee' | 'zaincash' | 'qicard' | 'switch_iraq';
    referenceCode?: string;
    notes?: string;
    idempotencyKey: string;
  }) => Promise<{
    success: boolean;
    message: string;
    payment?: StudentPayment;
  }>;

  // Personal Graduation Studio Designs ("استوديو التخرج" & "تصاميمي المحفوظة")
  savedDesigns: SavedStudioDesign[];
  saveStudioDesign: (
    design: Omit<SavedStudioDesign, 'id' | 'userId' | 'userName' | 'createdAt'>
  ) => Promise<{ success: boolean; message: string; design?: SavedStudioDesign }>;
  deleteStudioDesign: (
    designId: string
  ) => Promise<{ success: boolean; message: string }>;

  // Personal Account Settings ("إعدادات حسابي")
  updateMyProfileSettings: (params: {
    fullName: string;
    preferredTitle: 'nurse_m' | 'nurse_f';
    phone?: string;
    avatarUrl?: string;
  }) => Promise<{ success: boolean; message: string }>;

  // Granular Supervisor Permissions (Requirement 12 & 13)
  myPermissions: SupervisorPermissions;
  updateSupervisorPermissions: (params: {
    targetUserId: string;
    targetName: string;
    targetEmail?: string;
    permissions: SupervisorPermissions;
  }) => Promise<{ success: boolean; message: string }>;

  // SuperQi Payment Receipt Submissions & AI Verification (Requirements 2, 4, 5, 6, 7, 13)
  receiptSubmissions: PaymentReceiptSubmission[];
  submitSuperQiReceipt: (params: {
    studentId: string;
    studentNumber?: number;
    studentName: string;
    submittedRawName: string;
    identityConfirmed: boolean;
    requestAnalysis?: boolean;
    eventTarget?: PaymentEventTarget;
    amountIQD: number;
    transactionReference?: string;
    transactionDate?: string;
    notes?: string;
    file: File;
  }) => Promise<{
    success: boolean;
    message: string;
    submission?: PaymentReceiptSubmission;
  }>;
  approveSuperQiReceipt: (params: {
    submissionId: string;
    targetStudentIdOverride?: string;
    reviewNote?: string;
  }) => Promise<{ success: boolean; message: string }>;
  rejectSuperQiReceipt: (params: {
    submissionId: string;
    reason: string;
  }) => Promise<{ success: boolean; message: string }>;
  reanalyzeSuperQiReceipt: (
    submissionId: string
  ) => Promise<{
    success: boolean;
    message: string;
    analysis?: ReceiptAiAnalysisResult;
  }>;

  // Administrative Financial Adjustments & Settlements (Requirements 9 & 11)
  financialSettlements: FinancialSettlementRecord[];
  applyStudentFinancialAdjustment: (params: {
    studentId: string;
    newTotalFeeIQD: number;
    newPaidIQD: number;
    newRemainingIQD: number;
    newPaymentStatus?: PaymentStatus;
    reason: string;
    adminNotes?: string;
  }) => Promise<{ success: boolean; message: string }>;

  // Modules 3 & 4: Three-Tier Announcements & Telegram Bot Integration
  telegramSubscriptions: TelegramSubscriptionRecord[];
  telegramLinkCodes: TelegramLinkCodeRecord[];
  notificationLogs: NotificationDeliveryLog[];
  financialReportLogs: FinancialReportTelegramLog[];
  saveThreeTierAnnouncement: (params: {
    id?: string;
    title: string;
    content: string;
    audienceType: AnnouncementAudienceType;
    targetSupervisorChatIds?: string[];
    status: AnnouncementPublishStatus;
    isImportant: boolean;
    imageUrl?: string;
    linkUrl?: string;
    sendTelegramNow?: boolean;
  }) => Promise<{
    success: boolean;
    message: string;
    telegramResult?: { sentCount: number; failedCount: number; message: string };
  }>;
  removeThreeTierAnnouncement: (
    announcementId: string
  ) => Promise<{ success: boolean; message: string }>;
  markAnnouncementAsRead: (announcementId: string) => Promise<void>;
  createTelegramLinkCodeForUser: (params: {
    userId: string;
    userName: string;
    userRole: 'student' | 'supervisor' | 'admin';
    studentId?: string;
    studentNumber?: number;
  }) => Promise<TelegramLinkCodeRecord>;
  linkTelegramAccountWithChatId: (params: {
    chatId: string;
    telegramUsername?: string;
    telegramFirstName?: string;
    userId: string;
    userName: string;
    userRole: 'student' | 'supervisor' | 'admin';
    studentId?: string;
    studentNumber?: number;
    linkCodeUsed?: string;
  }) => Promise<{ success: boolean; message: string }>;
  changeTelegramSubscriptionStatus: (
    subscriptionId: string,
    newStatus: 'active' | 'unsubscribed' | 'blocked_by_user'
  ) => Promise<{ success: boolean; message: string }>;
  sendTargetedTelegramNotification: (params: {
    title: string;
    messageText: string;
    targetAudience:
      | 'all'
      | 'students'
      | 'supervisors'
      | 'specific_supervisors'
      | 'admins'
      | 'individual';
    targetSupervisorChatIds?: string[];
    targetStudentId?: string;
    targetUserId?: string;
    targetChatIdOverride?: string;
    imageUrl?: string;
    linkUrl?: string;
  }) => Promise<{
    success: boolean;
    sentCount: number;
    failedCount: number;
    message: string;
  }>;
  syncTelegramSubscribersFromBot: () => Promise<{
    success: boolean;
    totalCount: number;
    message: string;
  }>;
  setTelegramSubscriberVerifiedSupervisor: (
    subscriptionId: string,
    isVerifiedSupervisor: boolean
  ) => Promise<{ success: boolean; message: string }>;
  retryFailedTelegramLog: (logId: string) => Promise<{
    success: boolean;
    newlySentCount: number;
    stillFailedCount: number;
    message: string;
  }>;
  inviteTelegramSupervisorByUsername: (params: {
    telegramUsername: string;
    displayName: string;
    canViewFinancialDetails: boolean;
    canEditPayments: boolean;
  }) => Promise<{
    success: boolean;
    inviteLink?: string;
    message: string;
  }>;
  manageTelegramSupervisorAccess: (params: {
    subscriptionId: string;
    canViewFinancialDetails?: boolean;
    canEditPayments?: boolean;
    status?: 'active' | 'suspended' | 'unsubscribed' | 'pending_start';
    revokeSupervisorRole?: boolean;
  }) => Promise<{ success: boolean; message: string }>;
  sendFinancialReportViaTelegram: (params: {
    periodLabel: string;
    reportMode: 'detailed' | 'summary_only';
    items: FinancialReportStudentItem[];
    targetSupervisorIds?: string[];
  }) => Promise<{
    success: boolean;
    sentCount: number;
    failedCount: number;
    message: string;
  }>;
  executeBatchPaymentAdditions: (
    rows: BulkPaymentAdditionRow[]
  ) => Promise<{
    success: boolean;
    addedPaymentsCount: number;
    totalAddedIQD: number;
    message: string;
  }>;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentPage, setCurrentPage] = useState<PageRoute>('home');
  const [eventConfig, setEventConfig] = useState<EventConfig>(() =>
    LocalStorageManager.getEventConfig()
  );
  const [graduates, setGraduates] = useState<Graduate[]>(() =>
    LocalStorageManager.getGraduates()
  );
  const [payments, setPayments] = useState<PaymentTransaction[]>(() =>
    LocalStorageManager.getPayments()
  );
  const [announcements, setAnnouncements] = useState<Announcement[]>(() =>
    TelegramAndAnnouncementsStorage.getAnnouncements()
  );
  const [media, setMedia] = useState<MediaItem[]>(() =>
    LocalStorageManager.getMedia()
  );
  const [auditLogs, setAuditLogs] = useState<AuditLogEntry[]>(() =>
    LocalStorageManager.getAuditLogs()
  );
  const [activeReceipt, setActiveReceipt] = useState<PaymentTransaction | null>(
    null
  );

  // Scrub Party Student Management State
  const [scrubStudents, setScrubStudents] = useState<ScrubStudent[]>(() =>
    ScrubStudentStorage.getStudents()
  );
  const [studentPayments, setStudentPayments] = useState<StudentPayment[]>(() =>
    ScrubStudentStorage.getStudentPayments()
  );
  const [telegramSubscriptions, setTelegramSubscriptions] = useState<
    TelegramSubscriptionRecord[]
  >(() => TelegramAndAnnouncementsStorage.getTelegramSubscriptions());
  const [telegramLinkCodes, setTelegramLinkCodes] = useState<
    TelegramLinkCodeRecord[]
  >(() => TelegramAndAnnouncementsStorage.getTelegramLinkCodes());
  const [notificationLogs, setNotificationLogs] = useState<
    NotificationDeliveryLog[]
  >(() => TelegramAndAnnouncementsStorage.getNotificationLogs());
  const [financialReportLogs, setFinancialReportLogs] = useState<
    FinancialReportTelegramLog[]
  >(() => TelegramAndAnnouncementsStorage.getFinancialReportLogs());
  const [financialLinkRequests, setFinancialLinkRequests] = useState<
    FinancialLinkRequest[]
  >(() => LocalStorageManager.getFinancialLinkRequests());
  const [savedDesigns, setSavedDesigns] = useState<SavedStudioDesign[]>(() =>
    LocalStorageManager.getSavedStudioDesigns()
  );
  const [reconciliation46Report, setReconciliation46Report] =
    useState<Reconciliation46Report | null>(() =>
      getSavedReconciliation46Report()
    );
  const [siteAnalytics, setSiteAnalytics] = useState<ComputedSiteAnalytics>(() =>
    getCachedSiteAnalytics()
  );
  const [receiptSubmissions, setReceiptSubmissions] = useState<
    PaymentReceiptSubmission[]
  >([]);
  const [financialSettlements, setFinancialSettlements] = useState<
    FinancialSettlementRecord[]
  >([]);
  const inFlightReceiptApprovalRef = useRef<Set<string>>(new Set());

  // Record a real website visit on initial load & subscribe to real-time analytics, receipts, and settlements
  useEffect(() => {
    recordWebsiteVisitOncePerSession();
    const unsubAnalytics = subscribeToSiteAnalytics((updated) => {
      setSiteAnalytics(updated);
    });
    return () => unsubAnalytics();
  }, []);

  // Current session user
  const [currentUserId, setCurrentUserId] = useState<string | null>(null
  );

  // Firebase Auth & Workflow state
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseAuthLoading, setFirebaseAuthLoading] = useState<boolean>(true);
  const [resolvedAdminRole, setResolvedAdminRole] = useState<UserRole | null>(
    null
  );
  const [loggedInUsers, setLoggedInUsers] = useState<LoggedInUserAccount[]>(() =>
    getLocalLoggedInUsers()
  );
  const [googleAuthError, setGoogleAuthError] = useState<string | null>(null);
  const clearGoogleAuthError = useCallback(() => setGoogleAuthError(null), []);
  const [myRegistrationRequest, setMyRegistrationRequest] =
    useState<RegistrationRequestDoc | null>(null);
  const [pendingRegistrationRequests, setPendingRegistrationRequests] =
    useState<RegistrationRequestDoc[]>([]);
  const [moderatorRequests, setModeratorRequests] = useState<ModeratorRequest[]>(() =>
    getLocalModeratorRequests()
  );
  const [myModeratorRequest, setMyModeratorRequest] = useState<ModeratorRequest | null>(null);
  const [supervisors, setSupervisors] = useState<SupervisorRecord[]>([]);

  // Guards to prevent duplicate login processing between signInWithPopup, getRedirectResult, and onAuthStateChanged
  const redirectResultHandledRef = useRef<boolean>(false);
  const processedAuthSessionRef = useRef<{
    uid: string;
    targetRoute: PageRoute;
    navigated: boolean;
  } | null>(null);
  const inFlightAuthSessionRef = useRef<{
    uid: string;
    promise: Promise<PageRoute>;
  } | null>(null);

  const REDIRECT_PENDING_STORAGE_KEY = 'nursing_grad_2027_auth_redirect_pending';

  const isAndroidDevice = (): boolean => {
    if (typeof navigator === 'undefined') return false;
    return /Android/i.test(navigator.userAgent || '');
  };

  const shouldUseRedirectOnMobile = (): boolean => {
    if (typeof window === 'undefined' || typeof navigator === 'undefined') {
      return false;
    }
    const ua = navigator.userAgent || '';
    // Only force redirect inside restricted in-app WebViews (Instagram, Telegram, WhatsApp, Facebook, TikTok)
    // On standard Android Chrome / Samsung Internet / Safari, signInWithPopup works as a tab and avoids 3rd-party cookie blocking!
    const isInAppWebView =
      /(wv|FBAN|FBAV|Instagram|Telegram|WhatsApp|Line|Snapchat|TikTok)/i.test(
        ua
      );

    return isInAppWebView;
  };

  const logAndFormatGoogleAuthError = useCallback(
    (error: any, contextSource: string): string => {
      return mapFirebaseAuthErrorToArabic(error, contextSource);
    },
    []
  );

  // Unified post-authentication handler for Admin & Students with de-duplication
  const processAuthenticatedFirebaseUser = useCallback(
    async (
      user: FirebaseUser,
      options: { shouldNavigate: boolean }
    ): Promise<PageRoute> => {
      // 1. If already processed for this user UID, avoid repeating Firestore reads
      if (processedAuthSessionRef.current?.uid === user.uid) {
        if (
          options.shouldNavigate &&
          !processedAuthSessionRef.current.navigated
        ) {
          processedAuthSessionRef.current.navigated = true;
          setCurrentPage(processedAuthSessionRef.current.targetRoute);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return processedAuthSessionRef.current.targetRoute;
      }

      // 2. If currently in flight for this user UID, await existing promise instead of running twice
      if (inFlightAuthSessionRef.current?.uid === user.uid) {
        const resolvedRoute = await inFlightAuthSessionRef.current.promise;
        if (
          options.shouldNavigate &&
          processedAuthSessionRef.current &&
          !processedAuthSessionRef.current.navigated
        ) {
          processedAuthSessionRef.current.navigated = true;
          setCurrentPage(resolvedRoute);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return resolvedRoute;
      }

      const taskPromise = (async (): Promise<PageRoute> => {
        // Resolve admin role from bootstrap email/phone OR Firestore /admins/{uid}
        const adminRole = await resolveUserAdminRole(user);
        if(auth.currentUser?.uid!==user.uid)return 'home';
        setResolvedAdminRole(adminRole);

        // Record or update this user in /user_accounts/{uid} so the admin sees all logged-in accounts
        const recordedAccount = await recordLoggedInUserAccount(user, {
          role: adminRole || 'student',
        });
        setLoggedInUsers((prev) => [
          recordedAccount,
          ...prev.filter((u) => u.uid !== recordedAccount.uid),
        ]);

        if (adminRole !== null || isUserAdmin(user)) {
          setCurrentUserId(user.uid);
          LocalStorageManager.setCurrentUserId(user.uid);
          const viewerIsSuper =
            isUserAdmin(user) || adminRole === 'super_admin';

          try {
            const allUsers = await getAllLoggedInUserAccounts(viewerIsSuper);
            setLoggedInUsers(allUsers);
          } catch (e) {
            console.warn('Error fetching logged-in user accounts:', e);
          }

          try {
            const allModReqs = await getAllModeratorRequests(viewerIsSuper);
            setModeratorRequests(allModReqs);
            const allSups = await getAllSupervisors(viewerIsSuper);
            setSupervisors(allSups);
          } catch (e) {
            console.warn('Error fetching moderator requests/supervisors:', e);
          }

          try {
            const allReqs = await getAllRegistrationRequests();
            setPendingRegistrationRequests(
              allReqs.filter(
                (r) =>
                  r.status === 'pending'
              )
            );
          } catch (e) {
            console.warn('Error fetching pending registration requests:', e);
          }

          return 'admin_dashboard';
        }

        // Ordinary Student / Visitor check — immediately active upon login without mandatory admin approval
        let gradDoc: Graduate | null = null;
        try {
          const fetchedGrad = await getGraduateDoc(user.uid);
          if (
            fetchedGrad
          ) {
            gradDoc = fetchedGrad;
          }
        } catch (e) {
          console.warn('Error fetching graduate doc:', e);
        }

        if (gradDoc) {
          const validGrad: Graduate = {
            ...gradDoc,
            status: 'approved',
          };
          setGraduates((prev) => {
            if (prev.some((g) => g.id === validGrad.id)) {
              return prev.map((g) => (g.id === validGrad.id ? validGrad : g));
            }
            return [validGrad, ...prev];
          });
          setCurrentUserId(validGrad.id);
          LocalStorageManager.setCurrentUserId(validGrad.id);
        } else {
          setCurrentUserId(user.uid);
          LocalStorageManager.setCurrentUserId(user.uid);
        }

        try {
          const myReq = await getStudentRegistrationRequest(user.uid);
          if (
            myReq
          ) {
            setMyRegistrationRequest(myReq);
          } else {
            setMyRegistrationRequest(null);
          }
        } catch (e) {
          console.warn('Error fetching student registration request:', e);
        }

        try {
          const modReq = await getMyModeratorRequest(user.uid);
          setMyModeratorRequest(modReq);
          if (isUserAdmin(user)) {
            const allModReqs = await getAllModeratorRequests();
            setModeratorRequests(allModReqs);
          }
        } catch (e) {
          console.warn('Error fetching moderator request:', e);
        }

        return 'graduate_dashboard';
      })();

      inFlightAuthSessionRef.current = { uid: user.uid, promise: taskPromise };

      try {
        const targetRoute = await taskPromise;
        processedAuthSessionRef.current = {
          uid: user.uid,
          targetRoute,
          navigated: options.shouldNavigate,
        };
        if (options.shouldNavigate) {
          setCurrentPage(targetRoute);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
        return targetRoute;
      } finally {
        if (inFlightAuthSessionRef.current?.uid === user.uid) {
          inFlightAuthSessionRef.current = null;
        }
      }
    },
    []
  );

  // Read-only name directory for linking. Never synthesize a financial transaction at startup.
  const directory=React.useMemo<ScrubStudent[]>(()=>OFFICIAL_244_ROSTER.map(row=>({
    fullName:row.fullName,section:row.section,totalFeeIQD:row.totalFeeIQD,preferredTitle:row.preferredTitle,id:'scrub-stu-2027-'+String(row.globalNumber).padStart(3,'0'),studentNumber:row.globalNumber,normalizedName:normalizeArabicName(row.fullName),
    verifiedPaidIQD:0,pendingPaidIQD:0,remainingBalanceIQD:row.totalFeeIQD,paymentStatus:'unpaid',status:'active',isLinkedToAccount:false,createdAt:''
  })),[]);
  // Test connection and load cloud eventConfig on mount without overriding fixed countdown defaults
  useEffect(() => {
    testFirestoreConnection();
    getDoc(doc(db, 'settings', 'eventConfig'))
      .then((snap) => {
        if (snap.exists()) {
          const cloudCfg = snap.data() as Partial<EventConfig>;
          const isOldCloudBrandName =
            !cloudCfg.brandName ||
            cloudCfg.brandName === 'معهد التمريض — دفعة 2027' ||
            cloudCfg.brandName.includes('الكلية البوليتكنك');
          const isOldCloudSubtitle =
            !cloudCfg.brandSubtitle ||
            cloudCfg.brandSubtitle.includes('الكلية البوليتكنك') ||
            cloudCfg.brandSubtitle.includes('قسم تقنيات التمريض');

          setEventConfig((prev) => ({
            ...prev,
            ...cloudCfg,
            brandName: isOldCloudBrandName ? DEFAULT_CONFIG.brandName : cloudCfg.brandName!,
            brandSubtitle: isOldCloudSubtitle ? DEFAULT_CONFIG.brandSubtitle : cloudCfg.brandSubtitle!,
            aboutSiteText: cloudCfg.aboutSiteText?.trim() || prev.aboutSiteText || DEFAULT_CONFIG.aboutSiteText,
            organizers: DEFAULT_CONFIG.organizers,
            countdownEnabled: cloudCfg.countdownEnabled ?? true,
            countdownPublished: cloudCfg.countdownPublished ?? true,
            countdownDate: cloudCfg.countdownDate || '2026-12-12',
            countdownTime:
              !cloudCfg.countdownTime || cloudCfg.countdownTime === '09:00'
                ? '09:00:00'
                : cloudCfg.countdownTime,
            countdownTimezone: 'Asia/Baghdad',
            isScrubDateConfirmed: true,
            scrubCountdownEnabled: true,
          }));
        }
      })
      .catch(() => {
        // Ignore offline/unauthenticated read fallback
      });
  }, []);

  // Handle getRedirectResult ONLY when a redirect was explicitly initiated, avoiding false auth/internal-error on initial boot
  useEffect(() => {
    const hadPendingRedirectOnMount =
      typeof sessionStorage !== 'undefined' &&
      sessionStorage.getItem(REDIRECT_PENDING_STORAGE_KEY) === '1';

    if (!redirectResultHandledRef.current && hadPendingRedirectOnMount) {
      redirectResultHandledRef.current = true;
      getRedirectResult(auth, browserPopupRedirectResolver)
        .then(async (result) => {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.removeItem(REDIRECT_PENDING_STORAGE_KEY);
          }

          if (result?.user) {
            setGoogleAuthError(null);
            setFirebaseUser(result.user);
            await processAuthenticatedFirebaseUser(result.user, {
              shouldNavigate: true,
            });
          } else if (auth.currentUser) {
            await processAuthenticatedFirebaseUser(auth.currentUser, {
              shouldNavigate: true,
            });
          }
        })
        .catch((error: any) => {
          if (typeof sessionStorage !== 'undefined') {
            sessionStorage.removeItem(REDIRECT_PENDING_STORAGE_KEY);
          }
          const formattedMsg = logAndFormatGoogleAuthError(
            error,
            'getRedirectResult'
          );
          setGoogleAuthError(formattedMsg);
          setCurrentPage('login');
        });
    }

    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setResolvedAdminRole(null);
        setFirebaseUser(user);
        setFirebaseAuthLoading(false);
        const hadPendingRedirect =
          typeof sessionStorage !== 'undefined' &&
          sessionStorage.getItem(REDIRECT_PENDING_STORAGE_KEY) === '1';
        if (hadPendingRedirect && typeof sessionStorage !== 'undefined') {
          sessionStorage.removeItem(REDIRECT_PENDING_STORAGE_KEY);
        }
        await processAuthenticatedFirebaseUser(user, {
          shouldNavigate: hadPendingRedirect,
        });
      } else {
        setCurrentUserId(null);
        setFirebaseUser(null);
        setFirebaseAuthLoading(false);
        processedAuthSessionRef.current = null;
        inFlightAuthSessionRef.current = null;
        setResolvedAdminRole(null);
        setMyRegistrationRequest(null);
      }
    });

    return () => unsubscribe();
  }, [logAndFormatGoogleAuthError, processAuthenticatedFirebaseUser]);

  const matchedGraduateUser =
    graduates.find(
      (g) => !!firebaseUser && g.id === firebaseUser.uid
    ) || null;
  const matchedLoggedInAccount = firebaseUser
    ? loggedInUsers.find((u) => u.uid === firebaseUser.uid) || null
    : null;
  const activeSessionUid = firebaseUser?.uid || currentUserId || null;
  const linkedScrubRecord = activeSessionUid
    ? scrubStudents.find(
        (s) =>
          s.status === 'active' &&
          s.isLinkedToAccount &&
          s.linkedUserId === activeSessionUid
      )
    : undefined;

  const isFirebaseAdminAccount = Boolean(
    firebaseUser && (isUserAdmin(firebaseUser) || resolvedAdminRole !== null)
  );

  const currentUser: Graduate | null = isFirebaseAdminAccount && firebaseUser
    ? {
        id: firebaseUser.uid,
        fullName:
          matchedLoggedInAccount?.displayName ||
          firebaseUser.displayName ||
          'مصطفى علي حسون',
        email: firebaseUser.email || BOOTSTRAP_ADMIN_EMAIL,
        phone: firebaseUser.phoneNumber || '07800088386',
        role:
          resolvedAdminRole === 'super_admin' || isUserAdmin(firebaseUser)
            ? 'admin'
            : resolvedAdminRole || 'admin',
        status: 'approved',
        preferredTitle: 'nurse_m',
        displayTitle:
          matchedLoggedInAccount?.displayName ||
          firebaseUser.displayName ||
          'الممرض مصطفى علي حسون',
        cohortLabel: 'دفعة 2027',
        scrubDueIQD: 0,
        scrubPaidIQD: 0,
        scrubBalanceIQD: 0,
        scrubStatus: 'completed',
        gradDueIQD: 0,
        gradPaidIQD: 0,
        gradBalanceIQD: 0,
        gradStatus: 'completed',
        totalDueIQD: 0,
        totalPaidIQD: 0,
        remainingBalanceIQD: 0,
        createdAt: '2026-10-01',
      }
    : matchedGraduateUser
    ? {
        ...matchedGraduateUser,
        status: 'approved',
        linkedScrubStudentId:
          linkedScrubRecord?.id,
        scrubDueIQD:
          linkedScrubRecord?.totalFeeIQD ??
          matchedGraduateUser.scrubDueIQD ??
          35000,
        scrubPaidIQD:
          linkedScrubRecord?.verifiedPaidIQD ??
          matchedGraduateUser.scrubPaidIQD ??
          0,
        scrubBalanceIQD:
          linkedScrubRecord?.remainingBalanceIQD ??
          matchedGraduateUser.scrubBalanceIQD ??
          35000,
        scrubStatus:
          linkedScrubRecord?.paymentStatus ??
          matchedGraduateUser.scrubStatus ??
          'unpaid',
        totalDueIQD:
          (linkedScrubRecord?.totalFeeIQD ??
            matchedGraduateUser.scrubDueIQD ??
            35000) + (matchedGraduateUser.gradDueIQD ?? 50000),
        totalPaidIQD:
          (linkedScrubRecord?.verifiedPaidIQD ??
            matchedGraduateUser.scrubPaidIQD ??
            0) + (matchedGraduateUser.gradPaidIQD ?? 0),
        remainingBalanceIQD:
          (linkedScrubRecord?.remainingBalanceIQD ??
            matchedGraduateUser.scrubBalanceIQD ??
            35000) + (matchedGraduateUser.gradBalanceIQD ?? 50000),
      }
    : firebaseUser
    ? {
        id: firebaseUser.uid,
        fullName:
          matchedLoggedInAccount?.displayName ||
          firebaseUser.displayName ||
          (firebaseUser.email
            ? firebaseUser.email.split('@')[0]
            : firebaseUser.phoneNumber
            ? `طالب (${firebaseUser.phoneNumber})`
            : 'طالب مسجل'),
        email: firebaseUser.email || '',
        phone: firebaseUser.phoneNumber || '',
        role: 'graduate',
        status: 'approved',
        preferredTitle: linkedScrubRecord?.preferredTitle || 'nurse_m',
        displayTitle:
          matchedLoggedInAccount?.displayName ||
          firebaseUser.displayName ||
          (firebaseUser.email
            ? firebaseUser.email.split('@')[0]
            : firebaseUser.phoneNumber || 'طالب مسجل'),
        cohortLabel: 'دفعة 2027',
        linkedScrubStudentId: linkedScrubRecord?.id,
        scrubDueIQD: linkedScrubRecord?.totalFeeIQD ?? 35000,
        scrubPaidIQD: linkedScrubRecord?.verifiedPaidIQD ?? 0,
        scrubBalanceIQD: linkedScrubRecord?.remainingBalanceIQD ?? 35000,
        scrubStatus: linkedScrubRecord?.paymentStatus ?? 'unpaid',
        gradDueIQD: 50000,
        gradPaidIQD: 0,
        gradBalanceIQD: 50000,
        gradStatus: 'unpaid',
        totalDueIQD: (linkedScrubRecord?.totalFeeIQD ?? 35000) + 50000,
        totalPaidIQD: linkedScrubRecord?.verifiedPaidIQD ?? 0,
        remainingBalanceIQD:
          (linkedScrubRecord?.remainingBalanceIQD ?? 35000) + 50000,
        createdAt:
          matchedLoggedInAccount?.createdAt?.split('T')[0] ||
          new Date().toISOString().split('T')[0],
      }
    : null;

  // Server / Firebase Security Rules verified admin roles ONLY — never trust client-side localStorage flags
  const isSuperAdmin = Boolean(
    firebaseUser &&
      (isUserAdmin(firebaseUser) || resolvedAdminRole === 'super_admin')
  );
  const isAdmin = Boolean(
    firebaseUser &&
      (isSuperAdmin ||
        resolvedAdminRole === 'admin' ||
        resolvedAdminRole === 'moderator' ||
        resolvedAdminRole === 'finance_manager' ||
        resolvedAdminRole === 'event_manager')
  );
  const isModerator = Boolean(
    firebaseUser &&
      (isAdmin ||
        resolvedAdminRole === 'moderator' ||
        resolvedAdminRole === 'gallery_moderator' ||
        resolvedAdminRole === 'notification_manager')
  );
  const [verifiedRights, setRights] = useState<{uid:string,permissions:SupervisorPermissions}|null>(null);
  useEffect(()=>{
    setRights(null);
    if(!firebaseUser || isSuperAdmin)return;
    return onSnapshot(doc(db,'admins',firebaseUser.uid), snap=>{
      const data=snap.data();
      if(auth.currentUser?.uid!==firebaseUser.uid || snap.metadata.fromCache)return;
      if(!data?.reviewedV2 || !['admin','moderator','finance_manager','event_manager','gallery_moderator','notification_manager'].includes(data.role)){
        setResolvedAdminRole(null);setRights(null);return;
      }
      setResolvedAdminRole(data.role);
      setRights({uid:firebaseUser.uid,permissions:{...NO_SUPERVISOR_PERMISSIONS,...data.permissions}});
    },()=>{setRights(null);setResolvedAdminRole(null)});
  },[firebaseUser?.uid,isSuperAdmin]);
  const myPermissions = isSuperAdmin ? DEFAULT_SUPER_ADMIN_PERMISSIONS :
    verifiedRights && verifiedRights.uid===firebaseUser?.uid ? verifiedRights.permissions : NO_SUPERVISOR_PERMISSIONS;
  const canManageFinances = isSuperAdmin || (isModerator && myPermissions.view_payments_list===true);
  const canManageContent = isModerator;

  const actorDisplayName =
    currentUser?.displayTitle ||
    currentUser?.fullName ||
    firebaseUser?.email ||
    'مصطفى علي حسون (مدير النظام)';

  useEffect(()=>{
    setReceiptSubmissions([]);setFinancialSettlements([]);setActiveReceipt(null);
    if(!firebaseUser)return;
    const all=canManageFinances && myPermissions.view_financial_receipts;
    const receipts=collection(db,'payment_receipt_submissions');
    const off=onSnapshot(all?receipts:query(receipts,where('submitterUid','==',firebaseUser.uid)),snap=>{
      if(!snap.metadata.fromCache)setReceiptSubmissions(snap.docs.map(d=>({...d.data(),id:d.id} as PaymentReceiptSubmission)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)));
    },()=>setReceiptSubmissions([]));
    const offSettle=canManageFinances?subscribeToFinancialSettlements(setFinancialSettlements):undefined;
    return ()=>{off();offSettle?.()};
  },[firebaseUser?.uid,canManageFinances,myPermissions.view_financial_receipts]);

  const [linked, setLinked]=useState<{uid:string, students:ScrubStudent[], payments:StudentPayment[]}|null>(null);
  // Keep the original local roster. Merge server records by document ID only after authentication.
  useEffect(()=>{
    if(!firebaseUser)return;
    const uid=firebaseUser.uid;
    setLinked(null);
    if(!canManageFinances){
      const own=(name:string,key:'students'|'payments')=>onSnapshot(query(collection(db,name),where('linkedUserId','==',uid)),snap=>{
        if(snap.metadata.fromCache||snap.metadata.hasPendingWrites||auth.currentUser?.uid!==uid)return;
        const rows=snap.docs.map(d=>({...d.data(),id:d.id}));
        setLinked(prev=>({...((prev?.uid===uid&&prev)||{uid,students:[],payments:[]}),[key]:rows}));
      },()=>setLinked(null));
      const offStudents=own('scrub_students','students'),offPayments=own('student_payments','payments');
      return ()=>{offStudents();offPayments()};
    }
    const scoped=(name:string)=>collection(db,name);
    const watch=<T extends {id:string},>(name:string,save:React.Dispatch<React.SetStateAction<T[]>>)=>
      onSnapshot(scoped(name),snap=>{
        if(snap.metadata.fromCache||snap.metadata.hasPendingWrites||snap.empty)return;
        save(prev=>{const rows=new Map(prev.map(row=>[row.id,row]));
          snap.docs.forEach(d=>rows.set(d.id,{...rows.get(d.id),...d.data(),id:d.id} as T));return [...rows.values()]});
      },()=>{});
    const a=watch('scrub_students',setScrubStudents),b=watch('student_payments',setStudentPayments);
    return ()=>{a();b()};
  },[firebaseUser?.uid,canManageFinances]);

  const visibleRoster=React.useMemo(()=>{
    if(!firebaseUser)return [];
    if(canManageFinances)return scrubStudents;
    const records=new Map(directory.map(s=>[s.id,s]));
    for(const s of linked?.students||[])if(s.linkedUserId===firebaseUser.uid&&s.isLinkedToAccount)records.set(s.id,s);
    return [...records.values()];
  },[directory,scrubStudents,linked,canManageFinances,firebaseUser?.uid]);

  // Sync state changes with LocalStorage
  useEffect(() => {
    LocalStorageManager.saveEventConfig(eventConfig);
  }, [eventConfig]);

  useEffect(() => {
    LocalStorageManager.saveGraduates(graduates);
  }, [graduates]);

  useEffect(() => {
    LocalStorageManager.savePayments(payments);
  }, [payments]);

  useEffect(() => {
    LocalStorageManager.saveAnnouncements(announcements);
  }, [announcements]);

  useEffect(() => {
    LocalStorageManager.saveMedia(media);
  }, [media]);

  useEffect(() => {
    ScrubStudentStorage.saveStudents(scrubStudents);
  }, [scrubStudents]);

  useEffect(() => {
    ScrubStudentStorage.saveStudentPayments(studentPayments);
  }, [studentPayments]);

  useEffect(() => {
    LocalStorageManager.saveFinancialLinkRequests(financialLinkRequests);
  }, [financialLinkRequests]);

  const navigateTo = (page: PageRoute) => {
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // =========================================================================
  // SCRUB PARTY STUDENT MANAGEMENT SYSTEM ACTIONS (REQUIREMENTS 1 - 7)
  // =========================================================================

  // Helper to sync a linked student's Scrub Party financials to their Graduate profile
  const syncLinkedGraduateBalance = (
    updatedStu: ScrubStudent
  ) => {
    if (!updatedStu.isLinkedToAccount || !updatedStu.linkedUserId) return;
    setGraduates((prev) =>
      prev.map((g) => {
        if (g.id === updatedStu.linkedUserId) {
          const scrubDue = updatedStu.totalFeeIQD;
          const scrubPaid = updatedStu.verifiedPaidIQD;
          const scrubBal = updatedStu.remainingBalanceIQD;
          const gradDue = g.gradDueIQD || 50000;
          const gradPaid = g.gradPaidIQD || 0;
          const gradBal = Math.max(0, gradDue - gradPaid);
          return {
            ...g,
            linkedScrubStudentId: updatedStu.id,
            scrubDueIQD: scrubDue,
            scrubPaidIQD: scrubPaid,
            scrubBalanceIQD: scrubBal,
            scrubStatus: updatedStu.paymentStatus,
            totalDueIQD: scrubDue + gradDue,
            totalPaidIQD: scrubPaid + gradPaid,
            remainingBalanceIQD: scrubBal + gradBal,
          };
        }
        return g;
      })
    );
  };

  const importOfficial46List = async (): Promise<ImportReport> => {
    const report = await importOfficial46ScrubStudents({
      existingStudents: scrubStudents,
      existingPayments: studentPayments,
      existingGraduates: graduates,
      actorName: actorDisplayName,
    });
    const rec46 = await reconcileAndImportSubmitted46Names({
      existingStudents: report.students,
      existingPayments: report.studentPayments,
      actorName: actorDisplayName,
    });
    setScrubStudents(rec46.students);
    setStudentPayments(report.studentPayments);
    setReconciliation46Report(rec46.report);
    setAuditLogs(LocalStorageManager.getAuditLogs());
    return {
      ...report,
      students: rec46.students,
    };
  };

  const runReconcile46SubmittedNames = async (): Promise<Reconciliation46Report> => {
    const res = await reconcileAndImportSubmitted46Names({
      existingStudents: scrubStudents,
      existingPayments: studentPayments,
      actorName: actorDisplayName,
    });
    setScrubStudents(res.students);
    setReconciliation46Report(res.report);
    setAuditLogs(LocalStorageManager.getAuditLogs());
    return res.report;
  };

  const refreshSiteAnalytics = async (): Promise<void> => {
    const latest = await fetchSiteAnalyticsSnapshot();
    setSiteAnalytics(latest);
  };

  const importCustomStudentsList = async (
    entries: Array<{
      fullName: string;
      preferredTitle?: 'nurse_m' | 'nurse_f';
      initialDepositIQD?: number;
      totalFeeIQD?: number;
      phone?: string;
      institutionalStudentId?: string;
      notes?: string;
    }>
  ): Promise<ImportReport> => {
    const updatedStudents = [...scrubStudents];
    const updatedPayments = [...studentPayments];
    const flaggedDetails: Array<{
      studentName: string;
      studentNumber: number;
      reason: string;
    }> = [];

    let importedCount = 0;
    let skippedDuplicatesCount = 0;
    let flaggedForReviewCount = 0;
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split('T')[0];

    for (const raw of entries) {
      const cleanName = raw.fullName.trim();
      if (!cleanName || cleanName.length < 2) continue;

      const normName = normalizeArabicName(cleanName);

      // 1. Check exact duplicate in existing scrubStudents
      const exactMatch = updatedStudents.find(
        (s) => s.normalizedName === normName && s.status === 'active'
      );
      if (exactMatch) {
        skippedDuplicatesCount++;
        continue;
      }

      // 2. Check similar name in existing scrubStudents or graduates
      let needsReview = false;
      let reviewNote: string | undefined = undefined;
      let potentialMatchId: string | undefined = undefined;
      let potentialMatchName: string | undefined = undefined;

      for (const existingStu of updatedStudents) {
        const sim = checkNameSimilarity(cleanName, existingStu.fullName);
        if (sim.isSimilar && !sim.isExact) {
          needsReview = true;
          potentialMatchId = existingStu.id;
          potentialMatchName = existingStu.fullName;
          reviewNote = `تشابه محتمل مع الطالب رقم (${existingStu.studentNumber}) "${existingStu.fullName}". يرجى المراجعة.`;
          break;
        }
      }

      if (!needsReview) {
        for (const grad of graduates) {
          if (grad.id === 'grad-admin' || grad.id === 'grad-mod') continue;
          const sim = checkNameSimilarity(cleanName, grad.fullName);
          if (sim.isSimilar || sim.isExact) {
            needsReview = true;
            potentialMatchId = grad.id;
            potentialMatchName = grad.fullName;
            reviewNote = `يوجد حساب خريج باسم مشابه (${grad.fullName}). يرجى التحقق قبل ربط الحساب.`;
            break;
          }
        }
      }

      if (needsReview && reviewNote) {
        flaggedForReviewCount++;
      }

      const nextNumber = getNextSequentialStudentNumber(updatedStudents);
      const studentId = `scrub-stu-custom-${Date.now()}-${nextNumber}`;
      const totalFee =
        raw.totalFeeIQD !== undefined && raw.totalFeeIQD > 0
          ? raw.totalFeeIQD
          : 35000;
      const deposit = Math.max(
        0,
        Math.min(totalFee, Number(raw.initialDepositIQD) || 0)
      );

      if (needsReview && reviewNote) {
        flaggedDetails.push({
          studentName: cleanName,
          studentNumber: nextNumber,
          reason: reviewNote,
        });
      }

      if (deposit > 0) {
        const payId = `scrub-pay-${Date.now()}-${nextNumber}`;
        const receiptNum = `SCRUB-DEP-${String(nextNumber).padStart(3, '0')}`;
        updatedPayments.push({
          id: payId,
          studentId,
          studentNumber: nextNumber,
          studentName: cleanName,
          amountIQD: deposit,
          paymentType: 'initial_deposit',
          paymentMethod: 'cash',
          receiptNumber: receiptNum,
          referenceCode: `IMP-${nextNumber}-${Date.now().toString().slice(-4)}`,
          date: todayDate,
          time: new Date().toTimeString().substring(0, 5),
          notes: raw.notes || `دفعة أولية مستوردة (${deposit.toLocaleString()} د.ع)`,
          isVerified: true,
          verificationStatus: 'verified',
          recordedBy: actorDisplayName,
          verifiedBy: actorDisplayName,
          verifiedAt: nowIso,
          createdAt: nowIso,
        });
      }

      const newStudent: ScrubStudent = {
        id: studentId,
        studentNumber: nextNumber,
        fullName: cleanName,
        normalizedName: normName,
        preferredTitle: raw.preferredTitle || 'nurse_m',
        phone: raw.phone?.trim(),
        institutionalStudentId: raw.institutionalStudentId?.trim(),
        totalFeeIQD: totalFee,
        verifiedPaidIQD: deposit,
        pendingPaidIQD: 0,
        remainingBalanceIQD: Math.max(0, totalFee - deposit),
        paymentStatus: calculatePaymentStatus(deposit, totalFee),
        status: 'active',
        isLinkedToAccount: false,
        needsReview,
        reviewNote,
        potentialMatchId,
        potentialMatchName,
        notes: raw.notes?.trim() || 'تمت الإضافة عبر استيراد قائمة إضافية',
        createdAt: todayDate,
        updatedAt: nowIso,
      };

      updatedStudents.push(
        recalculateStudentFinancials(newStudent, updatedPayments)
      );
      importedCount++;
    }

    updatedStudents.sort((a, b) => a.studentNumber - b.studentNumber);
    setScrubStudents(updatedStudents);
    setStudentPayments(updatedPayments);

    if (auth.currentUser && importedCount > 0) {
      try {
        const batch = writeBatch(db);
        for (const s of updatedStudents) {
          const clean = Object.fromEntries(
            Object.entries(s).filter(([_, v]) => v !== undefined)
          );
          batch.set(doc(db, 'scrub_students', s.id), clean, { merge: true });
        }
        for (const p of updatedPayments) {
          const clean = Object.fromEntries(
            Object.entries(p).filter(([_, v]) => v !== undefined)
          );
          batch.set(doc(db, 'student_payments', p.id), clean, { merge: true });
        }
        await batch.commit();
      } catch (e) {
        console.warn('Firestore custom import sync notice:', e);
      }
    }

    await recordSystemAuditLog({
      action: 'استيراد دفعة طلبة إضافية',
      performedBy: actorDisplayName,
      details: `تم استيراد ${importedCount} طالب جديد، وتخطي ${skippedDuplicatesCount} اسم مكرر، وتحديد ${flaggedForReviewCount} سجل للمراجعة.`,
      affectedCount: importedCount,
      entityType: 'scrub_student',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      importedCount,
      skippedDuplicatesCount,
      flaggedForReviewCount,
      totalActiveStudents: updatedStudents.filter((s) => s.status === 'active')
        .length,
      students: updatedStudents,
      studentPayments: updatedPayments,
      flaggedDetails,
    };
  };

  const addScrubStudent = async (data: {
    fullName: string;
    preferredTitle: 'nurse_m' | 'nurse_f';
    initialDepositIQD?: number;
    totalFeeIQD?: number;
    phone?: string;
    institutionalStudentId?: string;
    notes?: string;
    isDepositVerified?: boolean;
  }) => {
    if (!canManageFinances) {
      return {
        success: false,
        message: 'غير مصرح لك بإضافة طلبة أو تعديل السجلات المالية.',
      };
    }

    const cleanName = data.fullName.trim();
    if (!cleanName || cleanName.length < 2) {
      return {
        success: false,
        message: 'يرجى إدخال اسم الطالب باللغة العربية بشكل صحيح.',
      };
    }

    const normName = normalizeArabicName(cleanName);
    const exactDuplicate = scrubStudents.find(
      (s) => s.status === 'active' && s.normalizedName === normName
    );
    if (exactDuplicate) {
      return {
        success: false,
        message: `الطالب "${exactDuplicate.fullName}" مسجل بالفعل في القائمة برقم (${exactDuplicate.studentNumber}). تم منع التكرار تلقائياً.`,
      };
    }

    const totalFee =
      data.totalFeeIQD !== undefined && data.totalFeeIQD > 0
        ? Number(data.totalFeeIQD)
        : 35000;
    const deposit = Math.max(0, Number(data.initialDepositIQD) || 0);

    if (deposit > totalFee) {
      return {
        success: false,
        message: `العربون المدخل (${deposit.toLocaleString()} د.ع) يتجاوز إجمالي رسوم حفلة السكراب (${totalFee.toLocaleString()} د.ع).`,
      };
    }

    // Check similarity with existing students or graduates to flag for review if similar
    let needsReview = false;
    let reviewNote: string | undefined = undefined;
    let potentialMatchId: string | undefined = undefined;
    let potentialMatchName: string | undefined = undefined;

    for (const existingStu of scrubStudents) {
      if (existingStu.status !== 'active') continue;
      const sim = checkNameSimilarity(cleanName, existingStu.fullName);
      if (sim.isSimilar) {
        needsReview = true;
        potentialMatchId = existingStu.id;
        potentialMatchName = existingStu.fullName;
        reviewNote = `تشابه في الاسم مع الطالب رقم (${existingStu.studentNumber}): ${existingStu.fullName}`;
        break;
      }
    }

    if (!needsReview) {
      for (const grad of graduates) {
        if (grad.id === 'grad-admin' || grad.id === 'grad-mod') continue;
        const sim = checkNameSimilarity(cleanName, grad.fullName);
        if (sim.isSimilar || sim.isExact) {
          needsReview = true;
          potentialMatchId = grad.id;
          potentialMatchName = grad.fullName;
          reviewNote = `يوجد حساب خريج مسجل باسم مشابه (${grad.fullName}). يرجى التحقق قبل ربط الحساب.`;
          break;
        }
      }
    }

    const nextNumber = getNextSequentialStudentNumber(scrubStudents);
    const permanentId = `scrub-stu-${Date.now()}-${nextNumber}`;
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split('T')[0];
    const isVerified = data.isDepositVerified !== false;

    const newPaymentsList = [...studentPayments];
    if (deposit > 0) {
      const paymentId = `scrub-pay-${Date.now()}-${nextNumber}`;
      const receiptNumber = `SCRUB-REC-${String(nextNumber).padStart(3, '0')}-${Math.floor(100 + Math.random() * 900)}`;
      const paymentRecord: StudentPayment = {
        id: paymentId,
        studentId: permanentId,
        studentNumber: nextNumber,
        studentName: cleanName,
        amountIQD: deposit,
        paymentType: deposit >= totalFee ? 'final_settlement' : 'initial_deposit',
        paymentMethod: 'cash',
        receiptNumber,
        referenceCode: `CASH-${Math.floor(10000 + Math.random() * 90000)}`,
        date: todayDate,
        time: new Date().toTimeString().substring(0, 5),
        notes: data.notes?.trim() || 'دفعة أولية عند إضافة الطالب',
        isVerified,
        verificationStatus: isVerified ? 'verified' : 'pending',
        recordedBy: actorDisplayName,
        verifiedBy: isVerified ? actorDisplayName : undefined,
        verifiedAt: isVerified ? nowIso : undefined,
        createdAt: nowIso,
      };
      newPaymentsList.unshift(paymentRecord);

      if (auth.currentUser) {
        try {
          const cleanPay = Object.fromEntries(
            Object.entries(paymentRecord).filter(([_, v]) => v !== undefined)
          );
          await setDoc(doc(db, 'student_payments', paymentRecord.id), cleanPay);
        } catch (e) {
          console.warn('Firestore payment create notice:', e);
        }
      }
    }

    const rawStudent: ScrubStudent = {
      id: permanentId,
      studentNumber: nextNumber,
      fullName: cleanName,
      normalizedName: normName,
      preferredTitle: data.preferredTitle,
      phone: data.phone?.trim() || undefined,
      institutionalStudentId: data.institutionalStudentId?.trim() || undefined,
      totalFeeIQD: totalFee,
      verifiedPaidIQD: isVerified ? deposit : 0,
      pendingPaidIQD: isVerified ? 0 : deposit,
      remainingBalanceIQD: isVerified ? Math.max(0, totalFee - deposit) : totalFee,
      paymentStatus: calculatePaymentStatus(isVerified ? deposit : 0, totalFee),
      status: 'active',
      isLinkedToAccount: false,
      needsReview,
      reviewNote,
      potentialMatchId,
      potentialMatchName,
      notes: data.notes?.trim() || undefined,
      createdAt: todayDate,
      updatedAt: nowIso,
    };

    const finalStudent = recalculateStudentFinancials(
      rawStudent,
      newPaymentsList
    );

    const updatedStudents = [...scrubStudents, finalStudent].sort(
      (a, b) => a.studentNumber - b.studentNumber
    );
    setScrubStudents(updatedStudents);
    setStudentPayments(newPaymentsList);

    if (auth.currentUser) {
      try {
        const cleanStu = Object.fromEntries(
          Object.entries(finalStudent).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'scrub_students', finalStudent.id), cleanStu);
      } catch (e) {
        console.warn('Firestore student create notice:', e);
      }
    }

    await recordSystemAuditLog({
      action: 'إضافة طالب جديد لقائمة السكراب',
      performedBy: actorDisplayName,
      details: `تمت إضافة الطالب "${finalStudent.fullName}" بالتسلسل التلقائي رقم (${finalStudent.studentNumber}) ومعرف دائم (${finalStudent.id}). المدفوع الموثق: ${finalStudent.verifiedPaidIQD.toLocaleString()} د.ع، المتبقي: ${finalStudent.remainingBalanceIQD.toLocaleString()} د.ع.`,
      affectedCount: 1,
      entityType: 'scrub_student',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تمت إضافة "${finalStudent.fullName}" بنجاح بالرقم التسلسلي (${finalStudent.studentNumber})!`,
      student: finalStudent,
      flaggedForReview: needsReview,
    };
  };

  const updateScrubStudent = async (
    studentId: string,
    updates: {
      fullName?: string;
      preferredTitle?: 'nurse_m' | 'nurse_f';
      totalFeeIQD?: number;
      phone?: string;
      institutionalStudentId?: string;
      notes?: string;
    }
  ) => {
    if (!canManageFinances) {
      return {
        success: false,
        message: 'غير مصرح لك بتعديل بيانات الطلبة.',
      };
    }

    const existing = scrubStudents.find((s) => s.id === studentId);
    if (!existing) {
      return { success: false, message: 'سجل الطالب غير موجود.' };
    }

    const newName = updates.fullName !== undefined ? updates.fullName.trim() : existing.fullName;
    if (!newName || newName.length < 2) {
      return { success: false, message: 'الاسم الكامل غير صالح.' };
    }

    const normName = normalizeArabicName(newName);
    const conflict = scrubStudents.find(
      (s) => s.id !== studentId && s.status === 'active' && s.normalizedName === normName
    );
    if (conflict) {
      return {
        success: false,
        message: `يوجد طالب آخر بنفس الاسم "${conflict.fullName}" برقم (${conflict.studentNumber}).`,
      };
    }

    const newTotalFee =
      updates.totalFeeIQD !== undefined && updates.totalFeeIQD >= existing.verifiedPaidIQD
        ? Number(updates.totalFeeIQD)
        : existing.totalFeeIQD;

    if (
      updates.totalFeeIQD !== undefined &&
      updates.totalFeeIQD < existing.verifiedPaidIQD
    ) {
      return {
        success: false,
        message: `لا يمكن تخفيض الرسوم الكلية لأقل من مجموع المدفوعات الموثقة الحالية (${existing.verifiedPaidIQD.toLocaleString()} د.ع).`,
      };
    }

    const updatedRecord = recalculateStudentFinancials(
      {
        ...existing,
        fullName: newName,
        normalizedName: normName,
        preferredTitle: updates.preferredTitle ?? existing.preferredTitle,
        totalFeeIQD: newTotalFee,
        phone: updates.phone !== undefined ? updates.phone.trim() : existing.phone,
        institutionalStudentId:
          updates.institutionalStudentId !== undefined
            ? updates.institutionalStudentId.trim()
            : existing.institutionalStudentId,
        notes: updates.notes !== undefined ? updates.notes.trim() : existing.notes,
        updatedAt: new Date().toISOString(),
      },
      studentPayments
    );

    // Update studentName in associated payment records if name changed
    const updatedPays = studentPayments.map((p) =>
      p.studentId === studentId ? { ...p, studentName: newName } : p
    );

    setScrubStudents((prev) =>
      prev.map((s) => (s.id === studentId ? updatedRecord : s))
    );
    setStudentPayments(updatedPays);
    syncLinkedGraduateBalance(updatedRecord);

    if (auth.currentUser) {
      try {
        const cleanStu = Object.fromEntries(
          Object.entries(updatedRecord).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'scrub_students', studentId), cleanStu, {
          merge: true,
        });
      } catch (e) {
        console.warn('Firestore student update notice:', e);
      }
    }

    await recordSystemAuditLog({
      action: 'تعديل بيانات طالب في قائمة السكراب',
      performedBy: actorDisplayName,
      details: `تم تحديث بيانات الطالب رقم (${updatedRecord.studentNumber}) "${updatedRecord.fullName}".`,
      affectedCount: 1,
      entityType: 'scrub_student',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم حفظ تعديلات الطالب "${updatedRecord.fullName}" بنجاح.`,
    };
  };

  const archiveSingleScrubStudent = async (
    studentId: string,
    reason?: string
  ) => {
    if (!canManageFinances) {
      return {
        success: false,
        message: 'غير مصرح لك بأرشفة أو حذف سجلات الطلبة.',
      };
    }

    const target = scrubStudents.find((s) => s.id === studentId);
    if (!target) {
      return { success: false, message: 'سجل الطالب غير موجود.' };
    }

    const nowIso = new Date().toISOString();
    const updated: ScrubStudent = {
      ...target,
      status: 'archived',
      archivedAt: nowIso,
      archivedBy: actorDisplayName,
      notes: reason
        ? `${target.notes ? target.notes + ' • ' : ''}سبب الأرشفة: ${reason}`
        : target.notes,
      updatedAt: nowIso,
    };

    setScrubStudents((prev) =>
      prev.map((s) => (s.id === studentId ? updated : s))
    );

    if (auth.currentUser) {
      try {
        const cleanStu = Object.fromEntries(
          Object.entries(updated).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'scrub_students', studentId), cleanStu, {
          merge: true,
        });
      } catch (e) {
        console.warn('Firestore single archive notice:', e);
      }
    }

    await recordSystemAuditLog({
      action: 'أرشفة سجل طالب فردي',
      performedBy: actorDisplayName,
      details: `تم نقل الطالب رقم (${target.studentNumber}) "${target.fullName}" إلى الأرشيف مع الاحتفاظ الكامل بسجلاته المالية والوصولات لأغراض التدقيق.`,
      affectedCount: 1,
      entityType: 'scrub_student',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم أرشفة سجل الطالب "${target.fullName}" مع الاحتفاظ بوصولاته المالية في الأرشيف.`,
    };
  };

  const restoreSingleScrubStudent = async (studentId: string) => {
    if (!canManageFinances) {
      return {
        success: false,
        message: 'غير مصرح لك باستعادة السجلات المؤرشفة.',
      };
    }

    const target = scrubStudents.find((s) => s.id === studentId);
    if (!target) {
      return { success: false, message: 'سجل الطالب غير موجود.' };
    }

    const nowIso = new Date().toISOString();
    const restored: ScrubStudent = recalculateStudentFinancials(
      {
        ...target,
        status: 'active',
        updatedAt: nowIso,
      },
      studentPayments
    );

    setScrubStudents((prev) =>
      prev.map((s) => (s.id === studentId ? restored : s))
    );

    if (auth.currentUser) {
      try {
        const cleanStu = Object.fromEntries(
          Object.entries(restored).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'scrub_students', studentId), cleanStu, {
          merge: true,
        });
      } catch (e) {
        console.warn('Firestore restore student notice:', e);
      }
    }

    await recordSystemAuditLog({
      action: 'استعادة سجل طالب من الأرشيف',
      performedBy: actorDisplayName,
      details: `تمت استعادة الطالب رقم (${restored.studentNumber}) "${restored.fullName}" إلى القائمة النشطة بكامل أرصدته الموثقة.`,
      affectedCount: 1,
      entityType: 'scrub_student',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تمت استعادة الطالب "${restored.fullName}" إلى القائمة النشطة بنجاح.`,
    };
  };

  // REQUIREMENT 4: Super-Admin-Only "Delete Entire Student List" Action
  const deleteEntireStudentListSuperAdmin = async (
    confirmationPhrase: string
  ) => {
    // Backend & Role Enforcement: strictly super_admin only
    if (!isSuperAdmin) {
      await recordSystemAuditLog({
        action: 'محاولة غير مصرح بها لحذف قائمة الطلبة بالكامل',
        performedBy: actorDisplayName,
        actorRole: currentUser?.role || 'unauthorized',
        details: `تم حظر محاولة حذف قائمة طلبة حفلة السكراب بالكامل لأن المستخدم لا يمتلك صلاحية المدير الأعلى (super_admin).`,
        affectedCount: 0,
        entityType: 'security',
      });
      setAuditLogs(LocalStorageManager.getAuditLogs());
      return {
        success: false,
        message:
          'مرفوض أمنياً: إجراء حذف قائمة الطلبة بالكامل محصور حصرياً بالمدير الأعلى للنظام (Super Admin).',
      };
    }

    if (confirmationPhrase !== 'DELETE STUDENT LIST') {
      return {
        success: false,
        message:
          'عبارة التأكيد غير مطابقة. يجب كتابة العبارة الإلزامية DELETE STUDENT LIST بالأحرف الكبيرة بدقة.',
      };
    }

    const activeRecords = scrubStudents.filter((s) => s.status === 'active');
    if (activeRecords.length === 0) {
      return {
        success: false,
        message: 'لا توجد سجلات طلبة نشطة حالياً لحذفها.',
      };
    }

    const nowIso = new Date().toISOString();
    const archiveBatchId = `batch-del-${Date.now()}`;
    const affectedCount = activeRecords.length;

    // Soft-delete / archive ONLY the Scrub Party student list (retaining all financial records & receipts, never touching unrelated users/events/announcements/gallery)
    const archivedList = scrubStudents.map((s) =>
      s.status === 'active'
        ? {
            ...s,
            status: 'archived' as const,
            archivedAt: nowIso,
            archivedBy: actorDisplayName,
            archiveBatchId,
            updatedAt: nowIso,
          }
        : s
    );

    setScrubStudents(archivedList);

    if (auth.currentUser) {
      try {
        const batch = writeBatch(db);
        for (const s of archivedList) {
          const cleanStu = Object.fromEntries(
            Object.entries(s).filter(([_, v]) => v !== undefined)
          );
          batch.set(doc(db, 'scrub_students', s.id), cleanStu, { merge: true });
        }
        await batch.commit();
      } catch (e) {
        console.warn('Firestore batch archive notice:', e);
      }
    }

    await recordSystemAuditLog({
      action: 'حذف وأرشفة قائمة طلبة حفلة السكراب بالكامل (Super Admin)',
      performedBy: actorDisplayName,
      actorRole: 'super_admin',
      details: `قام المدير الأعلى بتنفيذ إجراء (حذف قائمة الطلبة بالكامل) بعد اجتياز التحقق المزدوج وكتابة DELETE STUDENT LIST. تم نقل ${affectedCount} سجل طالب إلى الأرشيف الآمن مع الاحتفاظ بكافة السجلات المالية والوصولات (${studentPayments.length} سند) وعدم المساس بحسابات المستخدمين أو الفعاليات أو الإعلانات أو المعرض.`,
      affectedCount,
      entityType: 'scrub_student',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم حذف قائمة الطلبة النشطة (${affectedCount} طالب/طالبة) ونقلها للأرشيف الآمن مع حفظ كافة السجلات المالية للتدقيق.`,
      archivedCount: affectedCount,
    };
  };

  // Super Admin Restore Entire Archived Student List
  const restoreEntireStudentListSuperAdmin = async () => {
    if (!isSuperAdmin) {
      return {
        success: false,
        message: 'غير مصرح لك! استعادة القائمة الكاملة محصورة بالمدير الأعلى للنظام (Super Admin).',
      };
    }

    const archivedRecords = scrubStudents.filter((s) => s.status === 'archived');
    if (archivedRecords.length === 0) {
      return {
        success: false,
        message: 'لا توجد سجلات طلبة مؤرشفة لاستعادتها.',
      };
    }

    const nowIso = new Date().toISOString();
    const restoredCount = archivedRecords.length;
    const restoredList = scrubStudents.map((s) =>
      s.status === 'archived'
        ? recalculateStudentFinancials(
            {
              ...s,
              status: 'active' as const,
              updatedAt: nowIso,
            },
            studentPayments
          )
        : s
    );

    setScrubStudents(restoredList);

    if (auth.currentUser) {
      try {
        const batch = writeBatch(db);
        for (const s of restoredList) {
          const cleanStu = Object.fromEntries(
            Object.entries(s).filter(([_, v]) => v !== undefined)
          );
          batch.set(doc(db, 'scrub_students', s.id), cleanStu, { merge: true });
        }
        await batch.commit();
      } catch (e) {
        console.warn('Firestore batch restore notice:', e);
      }
    }

    await recordSystemAuditLog({
      action: 'استعادة قائمة طلبة حفلة السكراب بالكامل من الأرشيف',
      performedBy: actorDisplayName,
      actorRole: 'super_admin',
      details: `قام المدير الأعلى باستعادة ${restoredCount} سجل طالب من الأرشيف إلى القائمة النشطة مع كافة أرصدتهم الموثقة.`,
      affectedCount: restoredCount,
      entityType: 'scrub_student',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تمت استعادة ${restoredCount} طالب/طالبة إلى القائمة النشطة بنجاح!`,
      restoredCount,
    };
  };

  // REQUIREMENT 5 & MODULE 2: Accurate Deposit & Balance Calculations + 4 Installments + Separate Scrub/Official Graduation
  const addStudentPayment = async (params: {
    studentId: string;
    amountIQD: number;
    paymentMethod: PaymentMethod;
    paymentType?: 'initial_deposit' | 'installment' | 'final_settlement';
    eventTarget?: PaymentEventTarget;
    installmentNumber?: number;
    date?: string;
    receiptNumber?: string;
    notes?: string;
    isVerified?: boolean;
    adminConfirmExceedFee?: boolean;
  }) => {
    if (!canManageFinances) {
      return {
        success: false,
        message: 'غير مصرح لك بتسجيل أو تعديل الدفعات المالية.',
      };
    }

    const student = scrubStudents.find((s) => s.id === params.studentId);
    if (!student) {
      return { success: false, message: 'سجل الطالب غير موجود.' };
    }

    const amount = Math.floor(Number(params.amountIQD) || 0);
    if (amount <= 0) {
      return {
        success: false,
        message: 'يجب أن يكون مبلغ الدفعة أكبر من صفر دينار عراقي.',
      };
    }

    const eventTarget: PaymentEventTarget = params.eventTarget || 'scrub_night';

    // Explicit Overpayment Validation per party type (with admin confirmation override)
    if (
      eventTarget === 'scrub_night' &&
      amount > student.remainingBalanceIQD &&
      !params.adminConfirmExceedFee
    ) {
      return {
        success: false,
        message: `رفض عملية الدفع الزائد: المبلغ المدخل (${amount.toLocaleString()} د.ع) أكبر من الرصيد المتبقي لحفلة السكراب (${student.remainingBalanceIQD.toLocaleString()} د.ع). الحد الأقصى المسموح به هو ${student.remainingBalanceIQD.toLocaleString()} د.ع (أو فعّل خيار التأكيد الإداري لتجاوز السقف).`,
      };
    }

    const customReceipt = params.receiptNumber?.trim();
    const existingStudentPays = studentPayments.filter(
      (p) =>
        p.studentId === student.id &&
        (p.eventTarget || 'scrub_night') === eventTarget &&
        p.verificationStatus !== 'voided'
    );

    if (customReceipt) {
      const receiptDup = studentPayments.find(
        (p) =>
          p.verificationStatus !== 'voided' &&
          p.receiptNumber.toLowerCase() === customReceipt.toLowerCase()
      );
      if (receiptDup) {
        return {
          success: false,
          message: `رقم الوصل (${customReceipt}) مستخدم مسبقاً لطالب (${receiptDup.studentName}). تم منع تكرار الدفعة.`,
        };
      }
    }

    const nowMs = Date.now();
    const rapidDuplicate = existingStudentPays.find((p) => {
      const createdMs = new Date(p.createdAt).getTime();
      return (
        p.amountIQD === amount &&
        Math.abs(nowMs - createdMs) < 10000 &&
        (p.notes || '') === (params.notes?.trim() || '')
      );
    });

    if (rapidDuplicate) {
      return {
        success: false,
        message:
          'تم رصد دفعة مماثلة لنفس الطالب بنفس القيمة قبل لحظات. تم منع التكرار المزدوج.',
      };
    }

    const nowIso = new Date().toISOString();
    const todayDate = params.date?.trim() || nowIso.split('T')[0];
    const nowTime = new Date().toTimeString().substring(0, 5);
    const isVerified = params.isVerified !== false;

    const seqCount = existingStudentPays.length + 1;
    const resolvedInstallmentNumber =
      params.installmentNumber && params.installmentNumber > 0
        ? params.installmentNumber
        : seqCount;

    const prefix = eventTarget === 'official_grad' ? 'GRAD-REC' : 'SCRUB-REC';
    const receiptNumber =
      customReceipt ||
      `${prefix}-${String(student.studentNumber).padStart(3, '0')}-${resolvedInstallmentNumber}-${Math.floor(100 + Math.random() * 900)}`;

    const paymentType =
      params.paymentType ||
      (eventTarget === 'scrub_night' && amount === student.remainingBalanceIQD
        ? 'final_settlement'
        : existingStudentPays.length === 0
        ? 'initial_deposit'
        : 'installment');

    const newPayment: StudentPayment = {
      id: `scrub-pay-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      studentId: student.id,
      studentNumber: student.studentNumber,
      studentName: student.fullName,
      linkedUserId: student.isLinkedToAccount ? student.linkedUserId : undefined,
      eventTarget,
      installmentNumber: resolvedInstallmentNumber,
      amountIQD: amount,
      paymentType,
      paymentMethod: params.paymentMethod,
      receiptNumber,
      referenceCode: `${params.paymentMethod === 'cash' ? 'CASH' : 'BANK'}-${Math.floor(10000 + Math.random() * 90000)}`,
      date: todayDate,
      time: nowTime,
      notes:
        params.notes?.trim() ||
        `الدفعة رقم (${resolvedInstallmentNumber}) — ${
          eventTarget === 'official_grad' ? 'الحفلة الرسمية' : 'حفلة السكراب'
        }`,
      isVerified,
      verificationStatus: isVerified ? 'verified' : 'pending',
      recordedBy: actorDisplayName,
      recordedByUid: auth.currentUser?.uid,
      verifiedBy: isVerified ? actorDisplayName : undefined,
      verifiedAt: isVerified ? nowIso : undefined,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const updatedPayments = [newPayment, ...studentPayments];
    const updatedStudent = recalculateStudentFinancials(
      {
        ...student,
        needsReview: false,
        matchStatus: 'confirmed',
        updatedAt: nowIso,
      },
      updatedPayments
    );

    setStudentPayments(updatedPayments);
    setScrubStudents((prev) =>
      prev.map((s) => (s.id === student.id ? updatedStudent : s))
    );
    syncLinkedGraduateBalance(updatedStudent);

    if (auth.currentUser) {
      try {
        const cleanPay = Object.fromEntries(
          Object.entries(newPayment).filter(([_, v]) => v !== undefined)
        );
        const cleanStu = Object.fromEntries(
          Object.entries(updatedStudent).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'student_payments', newPayment.id), cleanPay);
        await setDoc(doc(db, 'scrub_students', updatedStudent.id), cleanStu, {
          merge: true,
        });
      } catch (e) {
        console.warn('Firestore addStudentPayment sync notice:', e);
      }
    }

    const partyLabel =
      eventTarget === 'official_grad' ? 'الحفلة الرسمية' : 'حفلة السكراب';

    await recordSystemAuditLog({
      action: isVerified
        ? `تسجيل وتوثيق دفعة مالية (${partyLabel} — الدفعة ${resolvedInstallmentNumber})`
        : `تسجيل دفعة مالية قيد التدقيق (${partyLabel})`,
      performedBy: actorDisplayName,
      actorUid: auth.currentUser?.uid,
      details: `تم تسجيل مبلغ ${amount.toLocaleString()} د.ع للطالب رقم (${student.studentNumber}) "${student.fullName}" (${partyLabel} - الدفعة ${resolvedInstallmentNumber}) بوصل رقم (${receiptNumber}). إجمالي المدفوع الآن: ${
        eventTarget === 'official_grad'
          ? (updatedStudent.officialGradPaidIQD || 0).toLocaleString()
          : updatedStudent.verifiedPaidIQD.toLocaleString()
      } د.ع، المتبقي: ${
        eventTarget === 'official_grad'
          ? (updatedStudent.officialGradRemainingIQD || 0).toLocaleString()
          : updatedStudent.remainingBalanceIQD.toLocaleString()
      } د.ع.`,
      affectedCount: 1,
      amountIQD: amount,
      eventTarget,
      studentId: student.id,
      studentName: student.fullName,
      operationCategory: 'payment_added',
      entityType: 'student_payment',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    if (student.isLinkedToAccount && student.linkedUserId) {
      await sendAppNotification({
        title: isVerified ? 'إضافة إيصال مالي جديد لحسابك' : 'تسجيل دفعة قيد المراجعة',
        message: isVerified
          ? `تم إصدار وتوثيق الإيصال رقم (${receiptNumber}) بمبلغ ${amount.toLocaleString()} د.ع (${partyLabel}) في سجلك المالي. المتبقي الآن: ${updatedStudent.remainingBalanceIQD.toLocaleString()} د.ع.`
          : `تم تسجيل دفعة بمبلغ ${amount.toLocaleString()} د.ع وهي الآن قيد التدقيق من فريق التنظيم.`,
        type: isVerified ? 'receipt_added' : 'payment_status',
        targetAudience: 'user',
        targetUserId: student.linkedUserId,
        linkRoute: 'graduate_dashboard',
      });
    }

    // Automatic Telegram notification to the student if linked
    if (
      isVerified &&
      (student.telegramChatId ||
        telegramSubscriptions.some(
          (sub) => sub.studentId === student.id && sub.status === 'active'
        ))
    ) {
      const tgMsg =
        `💳 <b>إشعار تسجيل دفعة مالية جديدة</b>\n\n` +
        `👤 الطالب: <b>${student.fullName}</b>\n` +
        `🎉 الفعالية: ${partyLabel}\n` +
        `🔢 رقم الدفعة: الدفعة ${resolvedInstallmentNumber}\n` +
        `💰 المبلغ المسجل: <b>${amount.toLocaleString()} د.ع</b>\n` +
        `🧾 رقم الوصل: <code>${receiptNumber}</code>\n` +
        `✅ إجمالي المدفوع: <b>${
          eventTarget === 'official_grad'
            ? (updatedStudent.officialGradPaidIQD || 0).toLocaleString()
            : updatedStudent.verifiedPaidIQD.toLocaleString()
        } د.ع</b>\n` +
        `⏳ المتبقي: <b>${
          eventTarget === 'official_grad'
            ? (updatedStudent.officialGradRemainingIQD || 0).toLocaleString()
            : updatedStudent.remainingBalanceIQD.toLocaleString()
        } د.ع</b>`;

      dispatchTelegramNotification({
        title: `إيصال دفعة مالية — ${student.fullName}`,
        messageText: tgMsg,
        targetAudience: 'individual',
        targetStudentId: student.id,
        targetChatIdOverride: student.telegramChatId,
        sentBy: actorDisplayName,
        sentByUid: auth.currentUser?.uid,
        subscriptions: telegramSubscriptions,
        idempotencyKey: `pay-tg-${newPayment.id}`,
      })
        .then((res) => {
          setNotificationLogs(TelegramAndAnnouncementsStorage.getNotificationLogs());
          if (res.blockedChatIds.length > 0) {
            // Update blocked status if needed
          }
        })
        .catch(() => {});
    }

    return {
      success: true,
      message: `تم تسجيل الدفعة (${partyLabel} - الدفعة ${resolvedInstallmentNumber}) بمبلغ ${amount.toLocaleString()} د.ع وإصدار الوصل (${receiptNumber}). الرصيد المتبقي الآن: ${updatedStudent.remainingBalanceIQD.toLocaleString()} د.ع.`,
      payment: newPayment,
    };
  };

  const verifyStudentPayment = async (paymentId: string, verified: boolean) => {
    if (!canManageFinances) {
      return {
        success: false,
        message: 'غير مصرح لك بتوثيق أو إلغاء توثيق الدفعات المالية.',
      };
    }

    const targetPay = studentPayments.find((p) => p.id === paymentId);
    if (!targetPay) {
      return { success: false, message: 'سجل الدفعة غير موجود.' };
    }

    const student = scrubStudents.find((s) => s.id === targetPay.studentId);
    if (!student) {
      return { success: false, message: 'سجل الطالب المرتبط غير موجود.' };
    }

    // If verifying a pending payment, check that it won't cause overpayment
    if (verified && !targetPay.isVerified) {
      if (targetPay.amountIQD > student.remainingBalanceIQD) {
        return {
          success: false,
          message: `لا يمكن اعتماد هذه الدفعة (${targetPay.amountIQD.toLocaleString()} د.ع) لأنها تتجاوز الرصيد المتبقي للطالب (${student.remainingBalanceIQD.toLocaleString()} د.ع).`,
        };
      }
    }

    const nowIso = new Date().toISOString();
    const updatedPay: StudentPayment = {
      ...targetPay,
      isVerified: verified,
      verificationStatus: verified ? 'verified' : 'pending',
      verifiedBy: verified ? actorDisplayName : undefined,
      verifiedAt: verified ? nowIso : undefined,
      updatedAt: nowIso,
    };

    const updatedPayments = studentPayments.map((p) =>
      p.id === paymentId ? updatedPay : p
    );
    const updatedStudent = recalculateStudentFinancials(
      { ...student, updatedAt: nowIso },
      updatedPayments
    );

    setStudentPayments(updatedPayments);
    setScrubStudents((prev) =>
      prev.map((s) => (s.id === student.id ? updatedStudent : s))
    );
    syncLinkedGraduateBalance(updatedStudent);

    if (auth.currentUser) {
      try {
        const cleanPay = Object.fromEntries(
          Object.entries(updatedPay).filter(([_, v]) => v !== undefined)
        );
        const cleanStu = Object.fromEntries(
          Object.entries(updatedStudent).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'student_payments', updatedPay.id), cleanPay, {
          merge: true,
        });
        await setDoc(doc(db, 'scrub_students', updatedStudent.id), cleanStu, {
          merge: true,
        });
      } catch (e) {
        console.warn('Firestore verifyStudentPayment sync notice:', e);
      }
    }

    await recordSystemAuditLog({
      action: verified ? 'اعتماد وتوثيق دفعة مالية' : 'تحويل دفعة إلى قيد التدقيق',
      performedBy: actorDisplayName,
      details: `تم ${verified ? 'اعتماد' : 'إلغاء اعتماد'} الوصل (${targetPay.receiptNumber}) بقيمة ${targetPay.amountIQD.toLocaleString()} د.ع للطالب "${student.fullName}". المتبقي المؤكد: ${updatedStudent.remainingBalanceIQD.toLocaleString()} د.ع.`,
      affectedCount: 1,
      entityType: 'student_payment',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    const targetLinkedUid = student.linkedUserId || targetPay.linkedUserId;
    if (targetLinkedUid) {
      await sendAppNotification({
        title: verified
          ? 'تم اعتماد دفعتك المالية وإصدار الوصل'
          : 'تحديث حالة عملية الدفع',
        message: verified
          ? `تم اعتماد وتوثيق الوصل (${targetPay.receiptNumber}) بقيمة ${targetPay.amountIQD.toLocaleString()} د.ع في سجلك المالي. المتبقي الآن: ${updatedStudent.remainingBalanceIQD.toLocaleString()} د.ع.`
          : `تم تحويل الوصل (${targetPay.receiptNumber}) إلى حالة قيد المراجعة.`,
        type: verified ? 'receipt_added' : 'payment_status',
        targetAudience: 'user',
        targetUserId: targetLinkedUid,
        linkRoute: 'graduate_dashboard',
      });
    }

    return {
      success: true,
      message: verified
        ? `تم توثيق الدفعة (${targetPay.receiptNumber}) وتحديث الرصيد المتبقي إلى ${updatedStudent.remainingBalanceIQD.toLocaleString()} د.ع.`
        : `تم تحويل الدفعة (${targetPay.receiptNumber}) إلى حالة قيد المراجعة.`,
    };
  };

  const voidStudentPayment = async (paymentId: string, reason: string) => {
    if (!canManageFinances) {
      return {
        success: false,
        message: 'غير مصرح لك بإلغاء السندات المالية.',
      };
    }

    const targetPay = studentPayments.find((p) => p.id === paymentId);
    if (!targetPay) {
      return { success: false, message: 'سجل الدفعة غير موجود.' };
    }

    const student = scrubStudents.find((s) => s.id === targetPay.studentId);
    if (!student) {
      return { success: false, message: 'سجل الطالب المرتبط غير موجود.' };
    }

    const nowIso = new Date().toISOString();
    const cleanReason = reason.trim() || 'تعديل إداري';
    const voidedPay: StudentPayment = {
      ...targetPay,
      isVerified: false,
      verificationStatus: 'voided',
      voidReason: cleanReason,
      voidedBy: actorDisplayName,
      voidedAt: nowIso,
      notes: `${targetPay.notes ? targetPay.notes + ' • ' : ''}[ملغى: ${cleanReason}]`,
      updatedAt: nowIso,
    };

    const updatedPayments = studentPayments.map((p) =>
      p.id === paymentId ? voidedPay : p
    );
    const updatedStudent = recalculateStudentFinancials(
      { ...student, updatedAt: nowIso },
      updatedPayments
    );

    setStudentPayments(updatedPayments);
    setScrubStudents((prev) =>
      prev.map((s) => (s.id === student.id ? updatedStudent : s))
    );
    syncLinkedGraduateBalance(updatedStudent);

    if (auth.currentUser) {
      try {
        const cleanPay = Object.fromEntries(
          Object.entries(voidedPay).filter(([_, v]) => v !== undefined)
        );
        const cleanStu = Object.fromEntries(
          Object.entries(updatedStudent).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'student_payments', voidedPay.id), cleanPay, {
          merge: true,
        });
        await setDoc(doc(db, 'scrub_students', updatedStudent.id), cleanStu, {
          merge: true,
        });
      } catch (e) {
        console.warn('Firestore voidStudentPayment sync notice:', e);
      }
    }

    await recordSystemAuditLog({
      action: 'إلغاء/حذف سند دفع (مع حفظ الأثر المالي للتدقيق)',
      performedBy: actorDisplayName,
      actorUid: auth.currentUser?.uid,
      reason: cleanReason,
      eventTarget: targetPay.eventTarget || 'scrub_night',
      amountIQD: targetPay.amountIQD,
      studentId: student.id,
      studentName: student.fullName,
      operationCategory: 'payment_deleted',
      details: `تم إلغاء الوصل (${targetPay.receiptNumber}) بقيمة ${targetPay.amountIQD.toLocaleString()} د.ع للطالب "${student.fullName}". السبب: ${cleanReason}. الرصيد المتبقي بعد التعديل: ${updatedStudent.remainingBalanceIQD.toLocaleString()} د.ع.`,
      affectedCount: 1,
      entityType: 'student_payment',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم إلغاء الوصل (${targetPay.receiptNumber}) مع الاحتفاظ به في سجل التدقيق المالي. المتبقي الحالي: ${updatedStudent.remainingBalanceIQD.toLocaleString()} د.ع.`,
    };
  };

  // REQUIREMENT 6: Student Account Linking and Privacy
  const linkStudentToAccount = async (
    studentId: string,
    targetUser: {
      userId: string;
      email: string;
      fullName: string;
      phone?: string;
    }
  ) => {
    if (!canManageFinances || !myPermissions.manage_students) {
      return {
        success: false,
        message: 'غير مصرح لك بربط سجلات الطلبة بحسابات المستخدمين.',
      };
    }

    const student = scrubStudents.find((s) => s.id === studentId);
    if (!student) {
      return { success: false, message: 'سجل الطالب غير موجود.' };
    }

    // Ensure no other active student record is already linked to this userId
    const alreadyLinked = scrubStudents.find(
      (s) =>
        s.id !== studentId &&
        s.status === 'active' &&
        s.isLinkedToAccount &&
        s.linkedUserId === targetUser.userId
    );
    if (alreadyLinked) {
      return {
        success: false,
        message: `هذا الحساب مرتبط بالفعل بسجل الطالب رقم (${alreadyLinked.studentNumber}) "${alreadyLinked.fullName}".`,
      };
    }

    const nowIso = new Date().toISOString();
    const updatedStudent: ScrubStudent = {
      ...student,
      isLinkedToAccount: true,
      linkedUserId: targetUser.userId,
      linkedUserEmail: targetUser.email,
      linkedUserName: targetUser.fullName,
      linkedAt: nowIso,
      linkedBy: actorDisplayName,
      phone: student.phone || targetUser.phone,
      needsReview: false,
      reviewNote: undefined,
      updatedAt: nowIso,
    };

    const updatedPayments = studentPayments.map((p) =>
      p.studentId === studentId ? { ...p, linkedUserId: targetUser.userId } : p
    );

    try {
      await runTransaction(db,async tx=>{
        const ref=doc(db,'scrub_students',studentId);
        const snapshot=await tx.get(ref);
        const existing=snapshot.data();
        if(existing?.linkedUserId && existing.linkedUserId!==targetUser.userId)throw Error('already linked');
        if(!existing){
          if(!isSuperAdmin)throw Error('needs import');
          tx.set(ref,Object.fromEntries(Object.entries(updatedStudent).filter(([,v])=>v!==undefined)));
        }else{
          tx.update(ref,{isLinkedToAccount:true,linkedUserId:targetUser.userId,linkedUserName:targetUser.fullName,linkedUserEmail:targetUser.email,linkedBy:actorDisplayName,linkedAt:nowIso,updatedAt:nowIso});
        }
        for(const p of updatedPayments.filter(p=>p.studentId===studentId)){
          tx.set(doc(db,'student_payments',p.id),Object.fromEntries(Object.entries(p).filter(([,v])=>v!==undefined)),{merge:true});
        }
      });
    } catch {return {success:false,message:'تعذر توثيق الربط. تأكد من السجل والصلاحيات والاتصال.'}}
    setScrubStudents(prev=>prev.map(s=>s.id===studentId?updatedStudent:s));
    setStudentPayments(updatedPayments);
    syncLinkedGraduateBalance(updatedStudent);

    await recordSystemAuditLog({
      action: 'ربط موثق لسجل طالب بحساب مستخدم',
      performedBy: actorDisplayName,
      details: `تم التحقق وربط سجل الطالب رقم (${student.studentNumber}) "${student.fullName}" (المعرف الدائم: ${student.id}) بحساب المستخدم "${targetUser.fullName}" (${targetUser.email} | UID: ${targetUser.userId}).`,
      affectedCount: 1,
      entityType: 'scrub_student',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم ربط سجل الطالب "${student.fullName}" بحساب (${targetUser.email}) بشكل موثق وآمن!`,
    };
  };

  const unlinkStudentFromAccount = async (studentId: string) => {
    if (!canManageFinances) {
      return {
        success: false,
        message: 'غير مصرح لك بفك ارتباط الحسابات.',
      };
    }

    const student = scrubStudents.find((s) => s.id === studentId);
    if (!student) {
      return { success: false, message: 'سجل الطالب غير موجود.' };
    }

    const previousEmail = student.linkedUserEmail || student.linkedUserId || '';
    const nowIso = new Date().toISOString();

    const updatedStudent: ScrubStudent = {
      ...student,
      isLinkedToAccount: false,
      linkedUserId: undefined,
      linkedUserEmail: undefined,
      linkedUserName: undefined,
      linkedAt: undefined,
      linkedBy: undefined,
      updatedAt: nowIso,
    };

    const updatedPayments = studentPayments.map((p) =>
      p.studentId === studentId ? { ...p, linkedUserId: undefined } : p
    );

    try {
      const batch=writeBatch(db);
      batch.update(doc(db,'scrub_students',studentId),{isLinkedToAccount:false,linkedUserId:null,linkedUserEmail:null,linkedUserName:null,linkedAt:null,linkedBy:null,updatedAt:nowIso});
      studentPayments.filter(p=>p.studentId===studentId).forEach(p=>batch.update(doc(db,'student_payments',p.id),{linkedUserId:null}));
      await batch.commit();
    } catch {return {success:false,message:'تعذّر فك الارتباط. لم تُحفظ التغييرات.'}}
    setScrubStudents(prev=>prev.map(s=>s.id===studentId?updatedStudent:s));
    setStudentPayments(updatedPayments);

    await recordSystemAuditLog({
      action: 'إلغاء ربط حساب مستخدم من سجل طالب',
      performedBy: actorDisplayName,
      details: `تم فك ارتباط الحساب (${previousEmail}) عن سجل الطالب رقم (${student.studentNumber}) "${student.fullName}" مع الاحتفاظ بسجله المالي مستقلّاً.`,
      affectedCount: 1,
      entityType: 'scrub_student',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم فك ارتباط الحساب عن سجل الطالب "${student.fullName}" بنجاح.`,
    };
  };

  const resolveStudentReviewFlag = async (
    studentId: string,
    resolutionNote?: string
  ) => {
    if (!canManageFinances) {
      return {
        success: false,
        message: 'غير مصرح لك بتحديث حالة المراجعة.',
      };
    }

    const student = scrubStudents.find((s) => s.id === studentId);
    if (!student) {
      return { success: false, message: 'سجل الطالب غير موجود.' };
    }

    const nowIso = new Date().toISOString();
    const baseUpdated: ScrubStudent = {
      ...student,
      needsReview: false,
      matchStatus: student.verifiedPaidIQD > 0 ? 'confirmed' : 'unmatched',
      pendingReviewAmountIQD: undefined,
      reviewNote: undefined,
      notes: resolutionNote
        ? `${student.notes ? student.notes + ' • ' : ''}${resolutionNote}`
        : student.notes,
      updatedAt: nowIso,
    };
    const updated = recalculateStudentFinancials(baseUpdated, studentPayments);

    setScrubStudents((prev) =>
      prev.map((s) => (s.id === studentId ? updated : s))
    );

    if (auth.currentUser) {
      try {
        const cleanStu = Object.fromEntries(
          Object.entries(updated).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'scrub_students', studentId), cleanStu);
      } catch (e) {
        console.warn('Firestore resolveStudentReviewFlag notice:', e);
      }
    }

    await recordSystemAuditLog({
      action: 'مراجعة حالة مطابقة طالب',
      performedBy: actorDisplayName,
      details: `تمت مراجعة سجل الطالب رقم (${student.studentNumber}) "${student.fullName}" وإزالة تنبيه المراجعة (${resolutionNote || 'تأكيد إداري'}).`,
      affectedCount: 1,
      entityType: 'scrub_student',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم تحديث حالة المراجعة للطالب "${student.fullName}" بنجاح.`,
    };
  };

  const editStudentPayment = async (params: {
    paymentId: string;
    amountIQD: number;
    date: string;
    paymentMethod: PaymentMethod;
    installmentNumber?: number;
    receiptNumber?: string;
    notes?: string;
    reason?: string;
  }) => {
    if (!canManageFinances) {
      return {
        success: false,
        message: 'غير مصرح لك بتعديل الدفعات المالية.',
      };
    }

    const targetPay = studentPayments.find((p) => p.id === params.paymentId);
    if (!targetPay) {
      return { success: false, message: 'سجل الدفعة غير موجود.' };
    }

    const student = scrubStudents.find((s) => s.id === targetPay.studentId);
    if (!student) {
      return { success: false, message: 'سجل الطالب المرتبط غير موجود.' };
    }

    const newAmount = Math.floor(Number(params.amountIQD) || 0);
    if (newAmount <= 0) {
      return {
        success: false,
        message: 'يجب أن يكون مبلغ الدفعة أكبر من صفر دينار عراقي.',
      };
    }

    const payTarget = targetPay.eventTarget || 'scrub_night';
    const otherVerifiedSum = studentPayments
      .filter(
        (p) =>
          p.studentId === student.id &&
          (p.eventTarget || 'scrub_night') === payTarget &&
          p.id !== targetPay.id &&
          p.isVerified &&
          p.verificationStatus !== 'voided'
      )
      .reduce((sum, p) => sum + (Number(p.amountIQD) || 0), 0);

    const totalFee =
      payTarget === 'official_grad'
        ? student.officialGradTotalFeeIQD || 50000
        : student.totalFeeIQD > 0
        ? student.totalFeeIQD
        : 35000;

    if (payTarget === 'scrub_night' && otherVerifiedSum + newAmount > totalFee) {
      const maxAllowed = Math.max(0, totalFee - otherVerifiedSum);
      return {
        success: false,
        message: `لا يمكن تعديل الدفعة إلى (${newAmount.toLocaleString()} د.ع) لأن إجمالي المدفوع سيتجاوز مبلغ الحفلة الكامل (${totalFee.toLocaleString()} د.ع). الحد الأقصى المسموح لهذه الدفعة هو ${maxAllowed.toLocaleString()} د.ع.`,
      };
    }

    const nowIso = new Date().toISOString();
    const oldAmount = targetPay.amountIQD;
    const oldDate = targetPay.date;
    const oldNotes = targetPay.notes || '';
    const newDate = params.date.trim() || targetPay.date;
    const newNotes =
      params.notes !== undefined ? params.notes.trim() : targetPay.notes;

    const historyEntry = {
      editedAt: nowIso,
      editedBy: actorDisplayName,
      editedByUid: auth.currentUser?.uid,
      previousAmountIQD: oldAmount,
      newAmountIQD: newAmount,
      previousDate: oldDate,
      newDate,
      previousNotes: oldNotes,
      newNotes,
      reason: params.reason?.trim() || 'تحديث بيانات الدفعة',
    };

    const updatedPay: StudentPayment = {
      ...targetPay,
      amountIQD: newAmount,
      date: newDate,
      paymentMethod: params.paymentMethod,
      installmentNumber: params.installmentNumber ?? targetPay.installmentNumber,
      receiptNumber: params.receiptNumber?.trim() || targetPay.receiptNumber,
      notes: newNotes,
      editHistory: [...(targetPay.editHistory || []), historyEntry],
      updatedAt: nowIso,
    };

    const updatedPayments = studentPayments.map((p) =>
      p.id === targetPay.id ? updatedPay : p
    );
    const updatedStudent = recalculateStudentFinancials(
      { ...student, updatedAt: nowIso },
      updatedPayments
    );

    setStudentPayments(updatedPayments);
    setScrubStudents((prev) =>
      prev.map((s) => (s.id === student.id ? updatedStudent : s))
    );
    syncLinkedGraduateBalance(updatedStudent);

    if (auth.currentUser) {
      try {
        const cleanPay = Object.fromEntries(
          Object.entries(updatedPay).filter(([_, v]) => v !== undefined)
        );
        const cleanStu = Object.fromEntries(
          Object.entries(updatedStudent).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'student_payments', updatedPay.id), cleanPay, {
          merge: true,
        });
        await setDoc(doc(db, 'scrub_students', updatedStudent.id), cleanStu, {
          merge: true,
        });
      } catch (e) {
        console.warn('Firestore editStudentPayment sync notice:', e);
      }
    }

    await recordSystemAuditLog({
      action: 'تعديل دفعة مالية لطالب (سجل التعديلات)',
      performedBy: actorDisplayName,
      actorUid: auth.currentUser?.uid,
      reason: params.reason?.trim() || 'تعديل بيانات الدفعة',
      eventTarget: payTarget,
      amountIQD: newAmount,
      studentId: student.id,
      studentName: student.fullName,
      operationCategory: 'payment_edited',
      details: `تم تعديل الوصل (${updatedPay.receiptNumber}) للطالب رقم (${student.studentNumber}) "${student.fullName}": المبلغ من ${oldAmount.toLocaleString()} د.ع إلى ${newAmount.toLocaleString()} د.ع | التاريخ من (${oldDate}) إلى (${updatedPay.date})${oldNotes !== (updatedPay.notes || '') ? ` | تحديث الملاحظة` : ''}. إجمالي المدفوع الآن: ${updatedStudent.verifiedPaidIQD.toLocaleString()} د.ع، المتبقي: ${updatedStudent.remainingBalanceIQD.toLocaleString()} د.ع.`,
      affectedCount: 1,
      entityType: 'student_payment',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم حفظ تعديل الدفعة بنجاح وتسجيل العملية في سجل التعديلات. المدفوع الآن: ${updatedStudent.verifiedPaidIQD.toLocaleString()} د.ع، المتبقي: ${updatedStudent.remainingBalanceIQD.toLocaleString()} د.ع.`,
    };
  };

  const confirmStudentReviewDeposit = async (studentId: string) => {
    if (!canManageFinances) {
      return {
        success: false,
        message: 'غير مصرح لك باعتماد دفعات المراجعة.',
      };
    }

    const student = scrubStudents.find((s) => s.id === studentId);
    if (!student) {
      return { success: false, message: 'سجل الطالب غير موجود.' };
    }

    const depositAmount = student.pendingReviewAmountIQD || 2000;
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split('T')[0];
    const nowTime = new Date().toTimeString().substring(0, 5);
    const receiptNumber = `SCRUB-REV-${String(student.studentNumber).padStart(3, '0')}-${Math.floor(100 + Math.random() * 900)}`;

    const newPayment: StudentPayment = {
      id: `scrub-pay-rev-${student.studentNumber}-${Date.now()}`,
      studentId: student.id,
      studentNumber: student.studentNumber,
      studentName: student.fullName,
      linkedUserId: student.isLinkedToAccount ? student.linkedUserId : undefined,
      amountIQD: depositAmount,
      paymentType: 'initial_deposit',
      paymentMethod: 'cash',
      receiptNumber,
      referenceCode: `REV-CONFIRMED-${student.studentNumber}`,
      date: todayDate,
      time: nowTime,
      notes: `تم التحقق واعتماد عربون ملف الدفعات القديم (${student.matchedOldPaymentName || student.fullName}: ${depositAmount.toLocaleString()} د.ع)`,
      isVerified: true,
      verificationStatus: 'verified',
      recordedBy: actorDisplayName,
      recordedByUid: auth.currentUser?.uid,
      verifiedBy: actorDisplayName,
      verifiedAt: nowIso,
      createdAt: nowIso,
    };

    const updatedPayments = [newPayment, ...studentPayments];
    const groupKey = student.ambiguousGroupKey;

    const updatedStudentsList = scrubStudents.map((s) => {
      if (s.id === student.id) {
        return recalculateStudentFinancials(
          {
            ...s,
            needsReview: false,
            matchStatus: 'confirmed',
            pendingReviewAmountIQD: undefined,
            reviewNote: `تم اعتماد مطابقة العربون القديم (${s.matchedOldPaymentName || ''}: ${depositAmount.toLocaleString()} د.ع) بتاريخ ${todayDate}`,
            updatedAt: nowIso,
          },
          updatedPayments
        );
      }
      // If another student shared the same ambiguous old deposit record, clear their review flag automatically!
      if (groupKey && s.ambiguousGroupKey === groupKey && s.needsReview) {
        return recalculateStudentFinancials(
          {
            ...s,
            needsReview: false,
            matchStatus: s.verifiedPaidIQD > 0 ? 'confirmed' : 'unmatched',
            pendingReviewAmountIQD: undefined,
            reviewNote: `تم حسم الدفعة المشتركة (${s.matchedOldPaymentName || ''}) لصالح الطالب رقم (${student.studentNumber}) ${student.fullName}`,
            updatedAt: nowIso,
          },
          updatedPayments
        );
      }
      return s;
    });

    const targetUpdatedStudent = updatedStudentsList.find((s) => s.id === student.id)!;

    setStudentPayments(updatedPayments);
    setScrubStudents(updatedStudentsList);
    syncLinkedGraduateBalance(targetUpdatedStudent);

    if (auth.currentUser) {
      try {
        const cleanPay = Object.fromEntries(
          Object.entries(newPayment).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'student_payments', newPayment.id), cleanPay);

        for (const stu of updatedStudentsList) {
          if (stu.id === student.id || (groupKey && stu.ambiguousGroupKey === groupKey)) {
            const cleanStu = Object.fromEntries(
              Object.entries(stu).filter(([_, v]) => v !== undefined)
            );
            await setDoc(doc(db, 'scrub_students', stu.id), cleanStu, { merge: true });
          }
        }
      } catch (e) {
        console.warn('Firestore confirmStudentReviewDeposit notice:', e);
      }
    }

    await recordSystemAuditLog({
      action: 'اعتماد دفعة قديمة بعد المراجعة اليدوية',
      performedBy: actorDisplayName,
      details: `تم اعتماد عربون (${depositAmount.toLocaleString()} د.ع) للطالب رقم (${student.studentNumber}) "${student.fullName}" ومطابقته مع الاسم القديم (${student.matchedOldPaymentName || 'عربون سابق'}). المتبقي الآن: ${targetUpdatedStudent.remainingBalanceIQD.toLocaleString()} د.ع.`,
      affectedCount: 1,
      entityType: 'scrub_student',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم اعتماد العربون (${depositAmount.toLocaleString()} د.ع) للطالب "${student.fullName}" وتحديث حالته إلى «دفع عربون».`,
    };
  };

  const changeStudentPaymentStatusManual = async (
    studentId: string,
    targetStatus: PaymentStatus,
    note?: string
  ) => {
    if (!canManageFinances) {
      return {
        success: false,
        message: 'غير مصرح لك بتغيير حالة الدفع.',
      };
    }

    const student = scrubStudents.find((s) => s.id === studentId);
    if (!student) {
      return { success: false, message: 'سجل الطالب غير موجود.' };
    }

    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split('T')[0];
    const nowTime = new Date().toTimeString().substring(0, 5);
    const totalFee = student.totalFeeIQD > 0 ? student.totalFeeIQD : 35000;

    let nextPayments = [...studentPayments];
    let nextStudentBase: ScrubStudent = { ...student, updatedAt: nowIso };
    const newlyCreatedPays: StudentPayment[] = [];
    const modifiedPays: StudentPayment[] = [];

    if (targetStatus === 'needs_review') {
      nextStudentBase = {
        ...nextStudentBase,
        needsReview: true,
        matchStatus: 'needs_review',
        reviewNote: note?.trim() || student.reviewNote || 'تحتاج إلى مراجعة إدارية لحالة الدفع',
      };
    } else if (targetStatus === 'unpaid') {
      nextPayments = nextPayments.map((p) => {
        if (p.studentId === student.id && p.verificationStatus !== 'voided') {
          const voided: StudentPayment = {
            ...p,
            isVerified: false,
            verificationStatus: 'voided',
            notes: `${p.notes ? p.notes + ' • ' : ''}[تحويل الحالة إلى لم يدفع: ${note?.trim() || 'تعديل إداري'}]`,
            updatedAt: nowIso,
          };
          modifiedPays.push(voided);
          return voided;
        }
        return p;
      });
      nextStudentBase = {
        ...nextStudentBase,
        needsReview: false,
        matchStatus: 'unmatched',
        reviewNote: note?.trim() || undefined,
      };
    } else if (targetStatus === 'deposit' || targetStatus === 'partial') {
      if (student.verifiedPaidIQD === 0) {
        const depAmount = student.pendingReviewAmountIQD || 2000;
        const newPay: StudentPayment = {
          id: `scrub-pay-status-${student.studentNumber}-${Date.now()}`,
          studentId: student.id,
          studentNumber: student.studentNumber,
          studentName: student.fullName,
          amountIQD: depAmount,
          paymentType: 'initial_deposit',
          paymentMethod: 'cash',
          receiptNumber: `SCRUB-DEP-${String(student.studentNumber).padStart(3, '0')}-${Math.floor(100 + Math.random() * 900)}`,
          referenceCode: `STATUS-DEP-${student.studentNumber}`,
          date: todayDate,
          time: nowTime,
          notes: note?.trim() || 'تحديث الحالة إلى دفع عربون (2,000 د.ع)',
          isVerified: true,
          verificationStatus: 'verified',
          recordedBy: actorDisplayName,
          verifiedBy: actorDisplayName,
          verifiedAt: nowIso,
          createdAt: nowIso,
        };
        newlyCreatedPays.push(newPay);
        nextPayments = [newPay, ...nextPayments];
      }
      nextStudentBase = {
        ...nextStudentBase,
        needsReview: false,
        matchStatus: 'confirmed',
        reviewNote: note?.trim() || student.reviewNote,
      };
    } else if (targetStatus === 'completed') {
      const diff = Math.max(0, totalFee - student.verifiedPaidIQD);
      if (diff > 0) {
        const newPay: StudentPayment = {
          id: `scrub-pay-comp-${student.studentNumber}-${Date.now()}`,
          studentId: student.id,
          studentNumber: student.studentNumber,
          studentName: student.fullName,
          amountIQD: diff,
          paymentType: 'final_settlement',
          paymentMethod: 'cash',
          receiptNumber: `SCRUB-FULL-${String(student.studentNumber).padStart(3, '0')}-${Math.floor(100 + Math.random() * 900)}`,
          referenceCode: `STATUS-FULL-${student.studentNumber}`,
          date: todayDate,
          time: nowTime,
          notes: note?.trim() || 'تسديد المبلغ الكامل لحفلة التخرج (مكتمل)',
          isVerified: true,
          verificationStatus: 'verified',
          recordedBy: actorDisplayName,
          verifiedBy: actorDisplayName,
          verifiedAt: nowIso,
          createdAt: nowIso,
        };
        newlyCreatedPays.push(newPay);
        nextPayments = [newPay, ...nextPayments];
      }
      nextStudentBase = {
        ...nextStudentBase,
        needsReview: false,
        matchStatus: 'confirmed',
        reviewNote: note?.trim() || student.reviewNote,
      };
    }

    const updatedStudent = recalculateStudentFinancials(nextStudentBase, nextPayments);

    setStudentPayments(nextPayments);
    setScrubStudents((prev) =>
      prev.map((s) => (s.id === student.id ? updatedStudent : s))
    );
    syncLinkedGraduateBalance(updatedStudent);

    if (auth.currentUser) {
      try {
        for (const p of [...newlyCreatedPays, ...modifiedPays]) {
          const cleanPay = Object.fromEntries(
            Object.entries(p).filter(([_, v]) => v !== undefined)
          );
          await setDoc(doc(db, 'student_payments', p.id), cleanPay, { merge: true });
        }
        const cleanStu = Object.fromEntries(
          Object.entries(updatedStudent).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'scrub_students', updatedStudent.id), cleanStu, {
          merge: true,
        });
      } catch (e) {
        console.warn('Firestore changeStudentPaymentStatusManual notice:', e);
      }
    }

    await recordSystemAuditLog({
      action: 'تغيير حالة الدفع لطالب',
      performedBy: actorDisplayName,
      details: `تم تغيير حالة الدفع للطالب رقم (${student.studentNumber}) "${student.fullName}" إلى (${targetStatus}). المدفوع الآن: ${updatedStudent.verifiedPaidIQD.toLocaleString()} د.ع، المتبقي: ${updatedStudent.remainingBalanceIQD.toLocaleString()} د.ع.`,
      affectedCount: 1,
      entityType: 'scrub_student',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم تحديث حالة الدفع للطالب "${student.fullName}" بنجاح.`,
    };
  };

  // =========================================================================
  // EXISTING AUTH, GRADUATES, ANNOUNCEMENTS & MEDIA WORKFLOWS
  // =========================================================================

  const login = (emailOrPhone: string) => {
    const cleanInput = emailOrPhone.trim().toLowerCase();
    const cleanPhone = emailOrPhone.trim().replace(/[^0-9]/g, '');

    const found = graduates.find((g) => {
      const gEmail = g.email.toLowerCase();
      const gPhone = g.phone.replace(/[^0-9]/g, '');
      const gStudentId = g.studentId?.toLowerCase();
      return (
        gEmail === cleanInput ||
        (cleanPhone.length >= 7 && gPhone === cleanPhone) ||
        gStudentId === cleanInput
      );
    });

    if (!found) {
      return {
        success: false,
        message: 'لم يتم العثور على حساب بهذا البريد أو الهاتف أو رقم القيد.',
      };
    }

    if (found.status === 'pending') {
      return {
        success: false,
        message:
          'طلب تسجيلك لا يزال قيد المراجعة والتدقيق من قبل اللجنة المنظمة لمعهد التمريض. يرجى الانتظار لحين الاعتماد.',
      };
    }

    if (found.status === 'rejected' || found.status === 'suspended') {
      return {
        success: false,
        message:
          'تم تعليق أو رفض هذا الحساب. يرجى مراجعة اللجنة المنظمة لمعهد التمريض.',
      };
    }

    let activeUser = found;
    if (!found.isAdvanceLinked) {
      const { updatedGraduate } =
        LocalStorageManager.linkAdvancePaymentsForGraduate(found);
      activeUser = updatedGraduate;
      setGraduates(LocalStorageManager.getGraduates());
      setPayments(LocalStorageManager.getPayments());
    }

    setCurrentUserId(activeUser.id);
    LocalStorageManager.setCurrentUserId(activeUser.id);
    LocalStorageManager.addAuditLog({
      action: 'تسجيل دخول',
      performedBy: activeUser.displayTitle || activeUser.fullName,
      details: `تم تسجيل الدخول بنجاح بحساب (${activeUser.role === 'admin' ? 'مسؤول النظام' : activeUser.role === 'moderator' ? 'مشرف' : 'خريج'}).`,
      entityType: 'graduate',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    if (activeUser.role === 'admin' || activeUser.role === 'moderator') {
      navigateTo('admin_dashboard');
    } else {
      navigateTo('graduate_dashboard');
    }

    return {
      success: true,
      message: `مرحباً بك ${activeUser.displayTitle || activeUser.fullName}!`,
      user: activeUser,
    };
  };

  const logout = async () => {
    try {
      processedAuthSessionRef.current = null;
      inFlightAuthSessionRef.current = null;
      setResolvedAdminRole(null);
      setGoogleAuthError(null);
      clearPersistedVerifiedAuthUser();
      if (auth.currentUser) {
        await fbSignOut(auth);
      }
    } catch (err) {
      console.warn('Error during full sign out:', err);
    } finally {
      setFirebaseUser(null);
      setCurrentUserId(null);
      setMyRegistrationRequest(null);
      setMyModeratorRequest(null);
      LocalStorageManager.setCurrentUserId(null);
      try {
        localStorage.removeItem('nursing_app_current_user_id');
        localStorage.removeItem('nursing_verified_auth_user');
        localStorage.removeItem('nursing_auth_session_user');
        sessionStorage.clear();
      } catch (e) {
        // ignore
      }
      navigateTo('login');
    }
  };

  const loginWithPhoneOtp = (phone: string, otpCode: string) => {
    const cleanPhone = phone.trim().replace(/[^0-9]/g, '');
    if (!otpCode || otpCode.length < 4) {
      return {
        success: false,
        message:
          'رمز التحقق غير صحيح. يرجى إدخال رمز التحقق المكون من 4 أرقام على الأقل.',
      };
    }

    const found = graduates.find((g) => {
      const gClean = g.phone.replace(/[^0-9]/g, '');
      return gClean === cleanPhone || g.phone === phone.trim();
    });

    if (!found) {
      return {
        success: false,
        message:
          'رقم الهاتف غير مسجل في قوائم خريجي معهد التمريض (دفعة 2027).',
      };
    }

    if (found.status === 'pending') {
      return {
        success: false,
        message:
          'طلب تسجيلك قيد المراجعة والتدقيق من قبل اللجنة المنظمة لمعهد التمريض.',
      };
    }

    if (found.status === 'rejected' || found.status === 'suspended') {
      return {
        success: false,
        message: 'تم تعليق هذا الحساب. يرجى مراجعة اللجنة المنظمة.',
      };
    }

    let activeUser = found;
    if (!found.isAdvanceLinked) {
      const { updatedGraduate } =
        LocalStorageManager.linkAdvancePaymentsForGraduate(found);
      activeUser = updatedGraduate;
      setGraduates(LocalStorageManager.getGraduates());
      setPayments(LocalStorageManager.getPayments());
    }

    setCurrentUserId(activeUser.id);
    LocalStorageManager.setCurrentUserId(activeUser.id);
    LocalStorageManager.addAuditLog({
      action: 'تسجيل دخول برمز هاتف OTP',
      performedBy: activeUser.displayTitle || activeUser.fullName,
      details: `تم الدخول بنجاح عبر التحقق برقم الهاتف (${activeUser.phone}).`,
      entityType: 'graduate',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    if (activeUser.role === 'admin' || activeUser.role === 'moderator') {
      navigateTo('admin_dashboard');
    } else {
      navigateTo('graduate_dashboard');
    }

    return {
      success: true,
      message: `تم تسجيل الدخول بنجاح! مرحباً ${activeUser.displayTitle || activeUser.fullName}`,
      user: activeUser,
    };
  };

  const registerGraduate = (data: {
    fullName: string;
    email: string;
    phone: string;
    studentId?: string;
    preferredTitle?: 'nurse_m' | 'nurse_f';
    notes?: string;
  }) => {
    const emailExists = graduates.some(
      (g) => g.email.toLowerCase() === data.email.trim().toLowerCase()
    );
    if (emailExists) {
      return {
        success: false,
        message: 'البريد الإلكتروني مسجل مسبقاً في المنظومة.',
      };
    }

    const titlePrefix =
      data.preferredTitle === 'nurse_f' ? 'الممرضة' : 'الممرض';
    const displayTitle = `${titlePrefix} ${data.fullName.trim()}`;

    const scrubDue = eventConfig.scrubFeeIQD || 35000;
    const gradDue = eventConfig.officialGradFeeIQD || 50000;
    const totalDue = scrubDue + gradDue;

    const newGrad: Graduate = {
      id: 'grad-' + Date.now(),
      fullName: data.fullName.trim(),
      email: data.email.trim(),
      phone: data.phone.trim(),
      studentId:
        data.studentId?.trim() ||
        `NUR-2027-${Math.floor(100 + Math.random() * 900)}`,
      role: 'graduate',
      status: 'pending',
      preferredTitle: data.preferredTitle || 'nurse_m',
      displayTitle,
      cohortLabel: 'دفعة 2027',
      scrubDueIQD: scrubDue,
      scrubPaidIQD: 0,
      scrubBalanceIQD: scrubDue,
      scrubStatus: 'unpaid',
      gradDueIQD: gradDue,
      gradPaidIQD: 0,
      gradBalanceIQD: gradDue,
      gradStatus: 'unpaid',
      totalDueIQD: totalDue,
      totalPaidIQD: 0,
      remainingBalanceIQD: totalDue,
      createdAt: new Date().toISOString().split('T')[0],
      notes: data.notes?.trim() || 'طلب تسجيل خريج جديد عبر الموقع',
    };

    const { matchedTransactions, updatedGraduate } =
      LocalStorageManager.linkAdvancePaymentsForGraduate(newGrad);
    let linkedNotice: string | undefined = undefined;

    if (matchedTransactions.length > 0) {
      linkedNotice = `تم العثور على ${matchedTransactions.length} وصل دفع كاش/عربون مسجل مسبقاً برقم هاتفك وتم ربطه بحسابك تلقائياً!`;
    }

    setGraduates((prev) => [updatedGraduate, ...prev]);
    setPayments(LocalStorageManager.getPayments());

    LocalStorageManager.addAuditLog({
      action: 'طلب تسجيل خريج جديد',
      performedBy: updatedGraduate.displayTitle || updatedGraduate.fullName,
      details: `تم تقديم طلب تسجيل جديد بحالة (قيد المراجعة) برقم قيد ${updatedGraduate.studentId}. ${linkedNotice || ''}`,
      entityType: 'graduate',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message:
        'تم إرسال طلب تسجيلك بنجاح! سيتم تدقيق بياناتك واعتماد الحساب من قبل اللجنة المنظمة قريباً.',
      linkedAdvanceNotice: linkedNotice,
    };
  };

  const updateEventConfig = (updates: Partial<EventConfig>) => {
    const newConfig = { ...eventConfig, ...updates };
    setEventConfig(newConfig);

    if (auth.currentUser) {
      setDoc(doc(db, 'settings', 'eventConfig'), newConfig, { merge: true }).catch((err) => {
        console.warn('Could not sync eventConfig to Firestore:', err);
      });
    }

    LocalStorageManager.addAuditLog({
      action: 'تعديل إعدادات الحفل والعداد التنازلي',
      performedBy: actorDisplayName,
      details: 'تم تحديث إعدادات ومعلومات الحفل العامة وحالة العداد التنازلي.',
      entityType: 'config',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    // Automatic notification when party info or site banner is updated
    const isPartyInfoChanged =
      updates.scrubVenue !== undefined ||
      updates.scrubPartyDate !== undefined ||
      updates.scrubPartyDateDisplay !== undefined ||
      updates.countdownDate !== undefined;
    triggerAutomaticEventTelegramNotification({
      eventType: isPartyInfoChanged ? 'party_info_update' : 'important_site_update',
      title: isPartyInfoChanged
        ? 'تحديث رسمي في معلومات وموعد الحفل'
        : 'تحديث جديد في منصة تخرج دفعة التمريض 2027',
      bodyText: isPartyInfoChanged
        ? `تم تحديث تفاصيل الحفل في الموقع الرسمي:\n📍 الموقع: ${newConfig.scrubVenue || 'مسرح تفاحة المصور — بغداد'}\n⏰ الموعد: ${newConfig.scrubPartyDateDisplay || newConfig.countdownDate || '12/12/2026'}`
        : `تم تحديث إعدادات وتنبيهات الموقع الرسمي لدفعة التمريض 2027.`,
      dedupKey: `${new Date().toISOString().slice(0, 13)}-${isPartyInfoChanged ? 'party' : 'site'}`,
      actorName: actorDisplayName,
      actorUid: firebaseUser?.uid,
      subscriptions: telegramSubscriptions,
    })
      .then(() => {
        setNotificationLogs(TelegramAndAnnouncementsStorage.getNotificationLogs());
      })
      .catch(() => {});
  };

  const addGraduateManually = (newGrad: Graduate) => {
    setGraduates((prev) => [newGrad, ...prev]);
    LocalStorageManager.addAuditLog({
      action: 'إنشاء حساب خريج يدوياً',
      performedBy: actorDisplayName,
      details: `تم إضافة الخريج ${newGrad.displayTitle || newGrad.fullName} واعتماده مباشرة.`,
      entityType: 'graduate',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());
  };

  const deleteGraduate = (graduateId: string) => {
    const target = graduates.find((g) => g.id === graduateId);
    setGraduates((prev) => prev.filter((g) => g.id !== graduateId));
    LocalStorageManager.addAuditLog({
      action: 'حذف سجل خريج',
      performedBy: actorDisplayName,
      details: `تم حذف سجل الخريج: ${target?.displayTitle || target?.fullName || graduateId}`,
      entityType: 'graduate',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());
  };

  const approveGraduate = (graduateId: string) => {
    setGraduates((prev) =>
      prev.map((g) => {
        if (g.id === graduateId) {
          return {
            ...g,
            status: 'approved',
            approvedAt: new Date().toISOString().split('T')[0],
            approvedBy: actorDisplayName,
          };
        }
        return g;
      })
    );

    const target = graduates.find((g) => g.id === graduateId);
    LocalStorageManager.addAuditLog({
      action: 'اعتماد حساب خريج',
      performedBy: actorDisplayName,
      details: `تمت الموافقة وتفعيل حساب: ${target?.displayTitle || target?.fullName || graduateId}`,
      entityType: 'graduate',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());
  };

  const rejectGraduate = (graduateId: string) => {
    setGraduates((prev) =>
      prev.map((g) => (g.id === graduateId ? { ...g, status: 'rejected' } : g))
    );

    const target = graduates.find((g) => g.id === graduateId);
    LocalStorageManager.addAuditLog({
      action: 'رفض حساب خريج',
      performedBy: actorDisplayName,
      details: `تم رفض طلب: ${target?.displayTitle || target?.fullName || graduateId}`,
      entityType: 'graduate',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());
  };

  const suspendGraduate = (graduateId: string) => {
    setGraduates((prev) =>
      prev.map((g) => {
        if (g.id === graduateId) {
          const newStatus =
            g.status === 'suspended' ? 'approved' : 'suspended';
          return { ...g, status: newStatus };
        }
        return g;
      })
    );

    const target = graduates.find((g) => g.id === graduateId);
    LocalStorageManager.addAuditLog({
      action: 'تغيير حالة حساب',
      performedBy: actorDisplayName,
      details: `تم تعديل حالة حساب: ${target?.displayTitle || target?.fullName || graduateId}`,
      entityType: 'graduate',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());
  };

  const updateGraduateRole = (graduateId: string, newRole: UserRole) => {
    if (!isSuperAdmin) return;
    setGraduates((prev) =>
      prev.map((g) => (g.id === graduateId ? { ...g, role: newRole } : g))
    );
    const target = graduates.find((g) => g.id === graduateId);
    if (auth.currentUser && target) {
      setDoc(
        doc(db, 'admins', graduateId),
        {
          role: newRole,
          email: target.email,
          fullName: target.fullName,
          updatedAt: new Date().toISOString(),
          updatedBy: actorDisplayName,
        },
        { merge: true }
      ).catch(() => {});
    }
    LocalStorageManager.addAuditLog({
      action: 'تحديث الصلاحيات والأدوار (RBAC)',
      performedBy: actorDisplayName,
      details: `تم تغيير صلاحية (${target?.fullName || graduateId}) إلى الدور (${newRole}).`,
      entityType: 'graduate',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());
  };

  const recordPayment = ({
    graduateId,
    amountIQD,
    eventTarget,
    method,
    paymentStatus,
    matchingPhone,
    matchingStudentId,
    notes,
  }: {
    graduateId: string;
    amountIQD: number;
    eventTarget: PaymentEventTarget;
    method: PaymentMethod;
    paymentStatus?: 'deposit' | 'partial' | 'completed';
    matchingPhone?: string;
    matchingStudentId?: string;
    notes?: string;
  }) => {
    const grad = graduates.find((g) => g.id === graduateId);
    if (!grad && !matchingPhone) {
      return {
        success: false,
        message: 'الخريج غير موجود في المنظومة ولم يتم تزويد رقم هاتف للمطابقة.',
      };
    }

    if (amountIQD <= 0) {
      return {
        success: false,
        message: 'يجب أن يكون المبلغ المقبوض أكبر من صفر.',
      };
    }

    const now = new Date();
    const receiptNum = `REC-2026-${Math.floor(1000 + Math.random() * 9000)}`;
    const refCode = `${method === 'cash' ? 'CASH' : 'BANK'}-${Math.floor(10000 + Math.random() * 90000)}`;

    const targetDue =
      eventTarget === 'scrub_night'
        ? grad?.scrubDueIQD || eventConfig.scrubFeeIQD || 35000
        : grad?.gradDueIQD || eventConfig.officialGradFeeIQD || 50000;
    const resolvedStatus =
      paymentStatus ||
      (amountIQD >= targetDue
        ? 'completed'
        : amountIQD <= 20000
        ? 'deposit'
        : 'partial');

    const newPayment: PaymentTransaction = {
      id: 'pay-' + Date.now(),
      receiptNumber: receiptNum,
      graduateId: grad ? grad.id : `unlinked_${Date.now()}`,
      graduateName: grad
        ? grad.displayTitle || grad.fullName
        : `طالب قيد الربط (${matchingPhone})`,
      eventTarget,
      amountIQD: Math.floor(amountIQD),
      paymentStatus: resolvedStatus,
      matchingPhone: matchingPhone || grad?.phone,
      matchingStudentId: matchingStudentId || grad?.studentId,
      isLinked: Boolean(grad),
      date: now.toISOString().split('T')[0],
      time: now.toTimeString().substring(0, 5),
      method,
      notes:
        notes ||
        (method === 'cash'
          ? `قبض نقدي كاش (${resolvedStatus === 'deposit' ? 'عربون' : 'دفعة'})`
          : 'تحويل بنكي مدقق'),
      recordedBy: actorDisplayName,
      isVerified: true,
      referenceCode: refCode,
    };

    if (grad) {
      setGraduates((prev) =>
        prev.map((g) => {
          if (g.id === graduateId) {
            let scrubPaid = g.scrubPaidIQD || 0;
            let scrubBal = g.scrubBalanceIQD || 0;
            let gradPaid = g.gradPaidIQD || 0;
            let gradBal = g.gradBalanceIQD || 0;

            if (eventTarget === 'scrub_night') {
              scrubPaid += newPayment.amountIQD;
              scrubBal = Math.max(0, (g.scrubDueIQD || 35000) - scrubPaid);
            } else {
              gradPaid += newPayment.amountIQD;
              gradBal = Math.max(0, (g.gradDueIQD || 50000) - gradPaid);
            }

            const totalPaid = scrubPaid + gradPaid;
            const remaining = scrubBal + gradBal;

            return {
              ...g,
              scrubPaidIQD: scrubPaid,
              scrubBalanceIQD: scrubBal,
              scrubStatus: calculatePaymentStatus(
                scrubPaid,
                g.scrubDueIQD || 35000
              ),
              gradPaidIQD: gradPaid,
              gradBalanceIQD: gradBal,
              gradStatus: calculatePaymentStatus(
                gradPaid,
                g.gradDueIQD || 50000
              ),
              totalPaidIQD: totalPaid,
              remainingBalanceIQD: remaining,
            };
          }
          return g;
        })
      );
    }

    setPayments((prev) => [newPayment, ...prev]);

    const eventLabel =
      eventTarget === 'scrub_night' ? 'حفلة السكراب' : 'حفل التخرج الرسمي';
    LocalStorageManager.addAuditLog({
      action: `تسجيل دفعة (${eventLabel})`,
      performedBy: actorDisplayName,
      details: `تم قبض مبلغ ${newPayment.amountIQD.toLocaleString()} د.ع (${resolvedStatus === 'deposit' ? 'عربون' : 'دفعة'}) لحساب (${eventLabel}) للخريج (${newPayment.graduateName}) وإصدار الوصل (${receiptNum}).`,
      entityType: 'payment',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم تثبيت الدفعة بنجاح وإصدار الوصل رقم ${receiptNum}`,
      receipt: newPayment,
    };
  };

  const addAnnouncement = (ann: Omit<Announcement, 'id' | 'publishedAt'>) => {
    const newAnn: Announcement = {
      id: 'ann-' + Date.now(),
      publishedAt: new Date().toISOString().split('T')[0],
      ...ann,
    };
    setAnnouncements((prev) => [newAnn, ...prev]);

    LocalStorageManager.addAuditLog({
      action: 'نشر إعلان جديد',
      performedBy: actorDisplayName,
      details: `تم إضافة إعلان: "${newAnn.title}"`,
      entityType: 'announcement',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());
  };

  const updateAnnouncement = (id: string, updates: Partial<Announcement>) => {
    setAnnouncements((prev) =>
      prev.map((a) => (a.id === id ? { ...a, ...updates } : a))
    );
  };

  const deleteAnnouncement = (id: string) => {
    setAnnouncements((prev) => prev.filter((a) => a.id !== id));
  };

  const addMedia = (item: Omit<MediaItem, 'id' | 'uploadedAt'>) => {
    const newItem: MediaItem = {
      id: 'media-' + Date.now(),
      uploadedAt: new Date().toISOString().split('T')[0],
      status: 'approved',
      ...item,
    };
    setMedia((prev) => [newItem, ...prev]);

    LocalStorageManager.addAuditLog({
      action: 'إضافة صورة للمعرض العام',
      performedBy: actorDisplayName,
      details: `تمت إضافة وسائط: "${newItem.title}" في ألبوم ${newItem.album || newItem.category}`,
      entityType: 'config',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());
  };

  const deleteMedia = (id: string) => {
    setMedia((prev) => prev.filter((m) => m.id !== id));
  };

  const approveMedia = (id: string) => {
    setMedia((prev) =>
      prev.map((m) => (m.id === id ? { ...m, status: 'approved' } : m))
    );
  };

  const rejectMedia = (id: string) => {
    setMedia((prev) =>
      prev.map((m) => (m.id === id ? { ...m, status: 'rejected' } : m))
    );
  };

  const submitGraduateMedia = (item: {
    title: string;
    url: string;
    album?: string;
    category: MediaItem['category'];
  }) => {
    if (!currentUser) {
      return {
        success: false,
        message: 'يجب تسجيل الدخول لإرسال صور للنشر.',
      };
    }
    const newItem: MediaItem = {
      id: 'media-' + Date.now(),
      title: item.title,
      url: item.url,
      album: item.album || 'مشاركات الخريجين',
      category: item.category,
      isPublic: true,
      status: 'pending',
      submittedByGraduateId: currentUser.id,
      submittedByGraduateName:
        currentUser.displayTitle || currentUser.fullName,
      uploadedAt: new Date().toISOString().split('T')[0],
      sizeMb: 1.5,
    };
    setMedia((prev) => [newItem, ...prev]);

    LocalStorageManager.addAuditLog({
      action: 'تقديم صورة للنشر في المعرض',
      performedBy: currentUser.displayTitle || currentUser.fullName,
      details: `قدم الخريج صورة "${newItem.title}" بانتظار موافقة المشرف.`,
      entityType: 'config',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message:
        'تم إرسال الصورة بنجاح! ستظهر في المعرض العام بعد مراجعة المشرف.',
    };
  };

  // --- Real Firebase Student Registration & Approval Workflow ---

  const signInWithGoogleRedirect = async () => {
    setGoogleAuthError(null);
    // Try direct Google OAuth 2.0 GIS flow first if redirect is requested manually
    const directRes = await signInWithGoogleDirectOAuth();
    if (directRes.success && directRes.user) {
      setFirebaseUser(directRes.user);
      processedAuthSessionRef.current = null;
      await processAuthenticatedFirebaseUser(directRes.user, {
        shouldNavigate: true,
      });
      return { success: true };
    }

    try {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(REDIRECT_PENDING_STORAGE_KEY, '1');
      }
      await signInWithRedirect(
        auth,
        googleProvider,
        browserPopupRedirectResolver
      );
      return { success: true };
    } catch (redirectErr: any) {
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(REDIRECT_PENDING_STORAGE_KEY);
      }
      const formattedMsg = logAndFormatGoogleAuthError(
        redirectErr,
        'signInWithRedirect (Manual)'
      );
      setGoogleAuthError(formattedMsg);
      return {
        success: false,
        message: formattedMsg,
      };
    }
  };

  const signInWithGoogle = async () => {
    setGoogleAuthError(null);

    // 1. Direct redirect mode for embedded social WebViews where popups are unsupported
    if (shouldUseRedirectOnMobile()) {
      return signInWithGoogleRedirect();
    }

    // 2. Standard popup mode using explicit browserPopupRedirectResolver
    try {
      const res = await signInWithPopup(
        auth,
        googleProvider,
        browserPopupRedirectResolver
      );
      setFirebaseUser(res.user);
      await processAuthenticatedFirebaseUser(res.user, {
        shouldNavigate: true,
      });
      return { success: true };
    } catch (error: any) {
      const code = typeof error?.code === 'string' ? error.code : '';

      // When Firebase Identity Toolkit throws auth/internal-error (e.g. App Check Enforcement on Identity Toolkit),
      // automatically authenticate via Google Identity Services (GIS) OAuth 2.0 using project's official oAuthClientId!
      if (
        code === 'auth/internal-error' ||
        code === 'auth/operation-not-supported-in-this-environment' ||
        code === 'auth/web-storage-unsupported'
      ) {
        const directRes = await signInWithGoogleDirectOAuth();
        if (directRes.success && directRes.user) {
          setGoogleAuthError(null);
          setFirebaseUser(directRes.user);
          processedAuthSessionRef.current = null;
          await processAuthenticatedFirebaseUser(directRes.user, {
            shouldNavigate: true,
          });
          return { success: true };
        }
      }

      const formattedMsg = logAndFormatGoogleAuthError(error, 'signInWithPopup');

      if (code === 'auth/popup-blocked') {
        return signInWithGoogleRedirect();
      }

      setGoogleAuthError(formattedMsg);
      return {
        success: false,
        message: formattedMsg,
      };
    }
  };

  const registerWithEmail = async (params: {
    fullName: string;
    email: string;
    password: string;
  }) => {
    setGoogleAuthError(null);
    const res = await registerWithEmailPassword(params);
    if (res.success && res.user) {
      setFirebaseUser(res.user);
      await recordLoggedInUserAccount(res.user, {
        customDisplayName: params.fullName.trim(),
        role: isUserAdmin(res.user) ? 'super_admin' : 'student',
      });
      processedAuthSessionRef.current = null;
      await processAuthenticatedFirebaseUser(res.user, {
        shouldNavigate: true,
      });
    }
    return {
      success: res.success,
      message: res.message,
    };
  };

  const loginWithEmail = async (params: {
    email: string;
    password: string;
  }) => {
    setGoogleAuthError(null);
    const res = await signInWithEmailPassword(params);
    if (res.success && res.user) {
      setFirebaseUser(res.user);
      processedAuthSessionRef.current = null;
      await processAuthenticatedFirebaseUser(res.user, {
        shouldNavigate: true,
      });
    }
    return {
      success: res.success,
      message: res.message,
    };
  };

  const resetPassword = async (email: string) => {
    return sendFirebasePasswordReset(email);
  };

  const refreshLoggedInUsers = async () => {
    try {
      const allUsers = await getAllLoggedInUserAccounts(isSuperAdmin);
      setLoggedInUsers(allUsers);
    } catch (e) {
      console.warn('Refresh logged-in users error:', e);
    }
  };

  const updateMyDisplayName = async (displayName: string) => {
    const clean = displayName.trim();
    if (!clean || clean.length < 2) {
      return {
        success: false,
        message: 'يرجى إدخال الاسم بشكل صحيح (حرفين على الأقل).',
      };
    }
    if (!firebaseUser) {
      return {
        success: false,
        message: 'يرجى تسجيل الدخول أولاً.',
      };
    }
    const updated = await updateLoggedInUserDisplayName(firebaseUser.uid, clean);
    if (updated) {
      setLoggedInUsers((prev) => [
        updated,
        ...prev.filter((u) => u.uid !== updated.uid),
      ]);
      return {
        success: true,
        message: 'تم حفظ اسمك بنجاح!',
      };
    }
    return {
      success: false,
      message: 'تعذر تحديث الاسم، يرجى المحاولة مرة أخرى.',
    };
  };

  const signOutFirebase = async () => {
    try {
      processedAuthSessionRef.current = null;
      inFlightAuthSessionRef.current = null;
      setResolvedAdminRole(null);
      setGoogleAuthError(null);
      clearPersistedVerifiedAuthUser();
      await fbSignOut(auth);
      setFirebaseUser(null);
      setMyRegistrationRequest(null);
      logout();
    } catch (err) {
      console.warn('Error signing out:', err);
    }
  };

  const submitStudentRegistration = async (data: {
    fullName: string;
    preferredTitle: 'nurse_m' | 'nurse_f';
    studentId?: string;
    phoneNumber: string;
  }) => {
    if (!firebaseUser) {
      return {
        success: false,
        message: 'يرجى تسجيل الدخول عبر Google أو برقم الموبايل أولاً لربط هويتك المعتمدة.',
      };
    }

    try {
      await updateLoggedInUserDisplayName(firebaseUser.uid, data.fullName);
      const req = await submitRegistrationRequest({
        userId: firebaseUser.uid,
        fullName: data.fullName,
        preferredTitle: data.preferredTitle,
        studentId: data.studentId,
        phoneNumber: data.phoneNumber || firebaseUser.phoneNumber || '',
        email: firebaseUser.email || '',
        phoneVerified: Boolean(firebaseUser.phoneNumber),
      });
      setMyRegistrationRequest(req);
      return {
        success: true,
        message:
          'تم حفظ بياناتك بنجاح وتحديث ملفك الشخصي!',
      };
    } catch (err: any) {
      return {
        success: false,
        message: 'حدث خطأ أثناء حفظ البيانات: ' + (err.message || String(err)),
      };
    }
  };

  const approveStudentRegistration = async (
    request: RegistrationRequestDoc
  ) => {
    if (!firebaseUser || !isUserAdmin(firebaseUser)) {
      if (!isAdmin) {
        return {
          success: false,
          message:
            'غير مصرح لك باعتماد الطلبات. هذه الصلاحية محصورة بالمشرفين المعتمدين فقط.',
        };
      }
    }

    try {
      const newGrad = await approveStudentRequest(
        request,
        firebaseUser || ({ email: BOOTSTRAP_ADMIN_EMAIL, uid: 'admin' } as any)
      );

      setGraduates((prev) => [
        newGrad,
        ...prev.filter((g) => g.id !== newGrad.id),
      ]);
      setPendingRegistrationRequests((prev) =>
        prev.filter((r) => r.userId !== request.userId)
      );

      LocalStorageManager.addAuditLog({
        action: 'قبول طلب تسجيل خريج موثق',
        performedBy: firebaseUser?.email || 'مشرف النظام',
        details: `تم اعتماد وتسجيل ${newGrad.displayTitle || newGrad.fullName} وربط حسابه رسمياً. ${newGrad.isAdvanceLinked ? 'تم ربط دفعات كاش مسبقة!' : ''}`,
        entityType: 'graduate',
      });
      setAuditLogs(LocalStorageManager.getAuditLogs());

      return {
        success: true,
        message: `تم اعتماد وقبول الطالب (${newGrad.displayTitle || newGrad.fullName}) بنجاح! تم إنشاء سجله الرسمي وربط مدفوعاته.`,
        graduate: newGrad,
      };
    } catch (err: any) {
      return {
        success: false,
        message: 'فشل اعتماد الطلب: ' + (err.message || String(err)),
      };
    }
  };

  const rejectStudentRegistration = async (
    userId: string,
    reason: string
  ) => {
    if (!firebaseUser || !isUserAdmin(firebaseUser)) {
      if (!isAdmin) {
        return { success: false, message: 'غير مصرح لك برفض الطلبات.' };
      }
    }

    try {
      await rejectStudentRequest(
        userId,
        reason,
        firebaseUser || ({ email: BOOTSTRAP_ADMIN_EMAIL, uid: 'admin' } as any)
      );
      setPendingRegistrationRequests((prev) =>
        prev.filter((r) => r.userId !== userId)
      );

      LocalStorageManager.addAuditLog({
        action: 'رفض طلب تسجيل طالب',
        performedBy: firebaseUser?.email || 'مشرف النظام',
        details: `تم رفض الطلب لـ (${userId}) مع ذكر السبب: ${reason || 'شروط غير مستوفاة'}`,
        entityType: 'graduate',
      });
      setAuditLogs(LocalStorageManager.getAuditLogs());

      return {
        success: true,
        message: 'تم رفض طلب التسجيل وتسجيل سبب الرفض بنجاح.',
      };
    } catch (err: any) {
      return {
        success: false,
        message: 'فشل رفض الطلب: ' + (err.message || String(err)),
      };
    }
  };

  const refreshPendingRequests = async () => {
    try {
      const allReqs = await getAllRegistrationRequests();
      setPendingRegistrationRequests(
        allReqs.filter((r) => r.status === 'pending')
      );
    } catch (e) {
      console.warn('Refresh pending requests error:', e);
    }
  };

  const refreshModeratorRequests = async () => {
    try {
      const all = await getAllModeratorRequests(isSuperAdmin);
      setModeratorRequests(all);
    } catch (e) {
      console.warn('Refresh moderator requests error:', e);
    }
  };

  const refreshSupervisors = useCallback(async () => {
    try {
      const list = await getAllSupervisors(isSuperAdmin);
      setSupervisors(list);
    } catch (e) {
      console.warn('Refresh supervisors error:', e);
    }
  }, [isSuperAdmin]);

  useEffect(() => {
    if (isAdmin || isSuperAdmin || isModerator) {
      refreshSupervisors();
    }
  }, [isAdmin, isSuperAdmin, isModerator, refreshSupervisors]);

  const submitModeratorRequestAction = async (data: {
    userName: string;
    note?: string;
    userEmail?: string;
    userPhone?: string;
  }): Promise<{ success: boolean; notice: string }> => {
    const uid = firebaseUser?.uid || currentUser?.id;
    if (!uid) {
      return { success: false, notice: 'يجب تسجيل الدخول أولاً لتقديم طلب الإشراف.' };
    }
    const res = await fbSubmitModeratorRequest({
      userId: uid,
      userName: data.userName,
      userEmail: data.userEmail || firebaseUser?.email || currentUser?.email,
      userPhone: data.userPhone || firebaseUser?.phoneNumber || currentUser?.phone,
      note: data.note,
    });
    if (res.success && res.request) {
      setMyModeratorRequest(res.request);
      await refreshModeratorRequests();
      // Send persistent notification to administrators
      await sendAppNotification({
        title: 'طلب انضمام جديد لكادر الإشراف',
        message: `قدم الطالب (${data.userName}) طلباً للانضمام إلى كادر الإشراف على الدفعة والحفلات.`,
        type: 'moderator_request',
        targetAudience: 'admins',
        linkRoute: 'admin_dashboard',
      });
    }
    return { success: res.success, notice: res.notice };
  };

  const approveModeratorRequestAction = async (
    requestId: string
  ): Promise<{ success: boolean; notice: string }> => {
    const adminUid = firebaseUser?.uid || 'super_admin';
    const adminName = currentUser?.fullName || firebaseUser?.displayName || 'المشرف العام';
    const res = await fbApproveModeratorRequest(requestId, adminUid, adminName);
    if (res.success) {
      await refreshModeratorRequests();
      await refreshLoggedInUsers();
      await refreshSupervisors();
      const targetReq = moderatorRequests.find((r) => r.id === requestId || r.userId === requestId);
      const studentUid = targetReq?.userId || requestId;
      LocalStorageManager.addAuditLog({
        action: 'قبول طلب إشراف وترقية مستخدم',
        performedBy: actorDisplayName,
        details: `تمت الموافقة على طلب الإشراف للطالب (${targetReq?.userName || studentUid}) ومنحه صلاحيات مشرف معتمد.`,
        entityType: 'graduate',
      });
      setAuditLogs(LocalStorageManager.getAuditLogs());
      await sendAppNotification({
        title: 'تهانينا! تمت ترقيتك إلى مشرف معتمد 🎉',
        message: 'وافقت الإدارة على طلبك للانضمام إلى كادر الإشراف. يمكنك الآن الدخول للوحة الإشراف والمساهمة في تنظيم فعاليات الدفعة.',
        type: 'moderator_approval',
        targetAudience: 'user',
        targetUserId: studentUid,
        linkRoute: 'admin_dashboard',
      });
    }
    return res;
  };

  const rejectModeratorRequestAction = async (
    requestId: string,
    reason?: string
  ): Promise<{ success: boolean; notice: string }> => {
    const adminUid = firebaseUser?.uid || 'super_admin';
    const adminName = currentUser?.fullName || firebaseUser?.displayName || 'المشرف العام';
    const res = await fbRejectModeratorRequest(requestId, adminUid, adminName, reason);
    if (res.success) {
      await refreshModeratorRequests();
      await refreshLoggedInUsers();
      await refreshSupervisors();
      const targetReq = moderatorRequests.find((r) => r.id === requestId || r.userId === requestId);
      const studentUid = targetReq?.userId || requestId;
      await sendAppNotification({
        title: 'تحديث بخصوص طلب الانضمام للإشراف',
        message: reason?.trim() ? `تمت مراجعة طلبك: ${reason.trim()}` : 'تمت مراجعة طلبك من قبل المشرف العام.',
        type: 'general',
        targetAudience: 'user',
        targetUserId: studentUid,
        linkRoute: 'graduate_dashboard',
      });
    }
    return res;
  };

  const promoteUserToModeratorAction = async (targetUser: {
    uid: string;
    displayName: string;
    email?: string;
  }): Promise<{ success: boolean; notice: string }> => {
    if (!isSuperAdmin) {
      return {
        success: false,
        notice: 'عذراً، صلاحية ترقية المستخدمين إلى مشرفين محصورة بالمشرف العام الرئيسي فقط.',
      };
    }
    const adminUid = firebaseUser?.uid || 'super_admin';
    const adminName =
      currentUser?.fullName || firebaseUser?.displayName || 'المشرف العام';
    const res = await fbPromoteUserToModerator(targetUser, adminUid, adminName);
    if (res.success) {
      await refreshSupervisors();
      await refreshModeratorRequests();
      await refreshLoggedInUsers();
      LocalStorageManager.addAuditLog({
        action: 'ترقية مستخدم إلى مشرف (RBAC)',
        performedBy: actorDisplayName,
        details: `قام المشرف العام بترقية المستخدم (${targetUser.displayName} — UID: ${targetUser.uid}) إلى رتبة مشرف معتمد.`,
        entityType: 'graduate',
      });
      setAuditLogs(LocalStorageManager.getAuditLogs());
      await sendAppNotification({
        title: 'تمت ترقية حسابك إلى مشرف معتمد 🎉',
        message:
          'قام المشرف العام بترقية حسابك إلى مشرف معتمد في موقع تخرج قسم تقنيات التمريض — دفعة 2027. يمكنك الآن الوصول الكامل للوحة الإشراف.',
        type: 'moderator_approval',
        targetAudience: 'user',
        targetUserId: targetUser.uid,
        linkRoute: 'admin_dashboard',
      });
    }
    return res;
  };

  const revokeModeratorRoleAction = async (
    targetUserId: string
  ): Promise<{ success: boolean; notice: string }> => {
    if (!isSuperAdmin) {
      return { success: false, notice: 'عذراً، صلاحية إلغاء الإشراف محصورة بالمشرف العام فقط.' };
    }
    const adminUid = firebaseUser?.uid || 'super_admin';
    const adminName = currentUser?.fullName || firebaseUser?.displayName || 'المشرف العام';
    const res = await fbRevokeModeratorRole(targetUserId, adminUid, adminName);
    if (res.success) {
      await refreshSupervisors();
      await refreshModeratorRequests();
      await refreshLoggedInUsers();
      LocalStorageManager.addAuditLog({
        action: 'إلغاء صلاحيات مشرف (RBAC)',
        performedBy: actorDisplayName,
        details: `قام المشرف العام بإلغاء صلاحيات الإشراف للحساب (UID: ${targetUserId}) وإعادته إلى رتبة طالب.`,
        entityType: 'graduate',
      });
      setAuditLogs(LocalStorageManager.getAuditLogs());
      await sendAppNotification({
        title: 'إشعار إداري بخصوص صلاحية الإشراف',
        message: 'تم إلغاء صلاحية الإشراف وإعادة الحساب إلى رتبة طالب من قبل المشرف العام.',
        type: 'general',
        targetAudience: 'user',
        targetUserId,
        linkRoute: 'graduate_dashboard',
      });
    }
    return res;
  };

  // Sync financial link requests and saved studio designs from Firestore when user logs in
  useEffect(() => {
    if (!auth.currentUser) return;
    getDocs(canManageFinances?collection(db, 'financial_link_requests'):query(collection(db,'financial_link_requests'),where('userId','==',auth.currentUser.uid)))
      .then((snap) => {
        const list: FinancialLinkRequest[] = [];
        snap.forEach((d) => list.push(d.data() as FinancialLinkRequest));
        if (list.length > 0) {
          list.sort((a, b) => b.requestedAt.localeCompare(a.requestedAt));
          setFinancialLinkRequests((prev) => {
            const mergedMap = new Map<string, FinancialLinkRequest>();
            prev.forEach((r) => mergedMap.set(r.id, r));
            list.forEach((r) => mergedMap.set(r.id, r));
            return Array.from(mergedMap.values()).sort((a, b) =>
              b.requestedAt.localeCompare(a.requestedAt)
            );
          });
        }
      })
      .catch(() => {
        // Ignore offline/permission read fallback
      });

    getDocs(query(collection(db,'saved_designs'),where('userId','==',auth.currentUser.uid)))
      .then((snap) => {
        const uid = auth.currentUser?.uid;
        if (!uid) return;
        const list: SavedStudioDesign[] = [];
        snap.forEach((d) => {
          const item = d.data() as SavedStudioDesign;
          if (item.userId === uid) list.push(item);
        });
        if (list.length > 0) {
          setSavedDesigns((prev) => {
            const mergedMap = new Map<string, SavedStudioDesign>();
            prev.forEach((d) => mergedMap.set(d.id, d));
            list.forEach((d) => mergedMap.set(d.id, d));
            return Array.from(mergedMap.values()).sort((a, b) =>
              b.createdAt.localeCompare(a.createdAt)
            );
          });
        }
      })
      .catch(() => {});
  }, [firebaseUser?.uid,canManageFinances]);

  // =========================================================================
  // REQUIREMENT 3: STUDENT FINANCIAL RECORD LINKING ("العثور على سجلي المالي")
  // =========================================================================
  const submitFinancialLinkRequest = async (params: {
    targetScrubStudentId: string;
    phone?: string;
    institutionalStudentId?: string;
    note?: string;
  }): Promise<{ success: boolean; message: string }> => {
    const uid = firebaseUser?.uid || currentUser?.id;
    if (!uid || !currentUser) {
      return {
        success: false,
        message: 'يرجى تسجيل الدخول بحسابك الشخصي أولاً لتقديم طلب ربط السجل المالي.',
      };
    }

    // Check if user is already linked to an active student record
    const existingLink = scrubStudents.find(
      (s) =>
        s.status === 'active' &&
        s.isLinkedToAccount &&
        s.linkedUserId === uid
    );
    if (existingLink) {
      return {
        success: false,
        message: `حسابك مرتبط بالفعل بسجل الطالب رقم (${existingLink.studentNumber}) "${existingLink.fullName}".`,
      };
    }

    const targetStu = visibleRoster.find(
      (s) => s.id === params.targetScrubStudentId && s.status === 'active'
    );
    if (!targetStu) {
      return {
        success: false,
        message: 'السجل المالي المختار غير موجود في القائمة المعتمدة.',
      };
    }

    if (targetStu.isLinkedToAccount && targetStu.linkedUserId !== uid) {
      return {
        success: false,
        message:
          'هذا السجل المالي مرتبط بالفعل بحساب طالب آخر موثق ولا يمكن المطالبة به.',
      };
    }

    // Prevent duplicate pending requests from the same user
    const existingPending = financialLinkRequests.find(
      (r) => r.userId === uid && r.status === 'pending'
    );
    if (existingPending) {
      return {
        success: false,
        message: `لديك طلب ربط قيد المراجعة حالياً للسجل "${existingPending.targetStudentName}". يرجى انتظار تدقيق المشرفين.`,
      };
    }

    const nowIso = new Date().toISOString();
    const newReq: FinancialLinkRequest = {
      id: `fin-link-${uid}-${Date.now()}`,
      userId: uid,
      userName: currentUser.fullName,
      userEmail: currentUser.email || firebaseUser?.email || undefined,
      userPhone: params.phone?.trim() || currentUser.phone || undefined,
      institutionalStudentId: params.institutionalStudentId?.trim() || undefined,
      targetScrubStudentId: targetStu.id,
      targetStudentNumber: targetStu.studentNumber,
      targetStudentName: targetStu.fullName,
      targetStudentSection: targetStu.section,
      note: params.note?.trim() || undefined,
      status: 'pending',
      requestedAt: nowIso,
    };

    if(!auth.currentUser)return {success:false,message:'انتهت الجلسة.'};

    if (auth.currentUser) {
      try {
        const cleanReq = Object.fromEntries(
          Object.entries(newReq).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'financial_link_requests', newReq.id), cleanReq);
      } catch (e) {
        return {success:false,message:'تعذّر حفظ طلب الربط. حاول مرة أخرى.'};
      }
    }

    setFinancialLinkRequests(prev=>[newReq,...prev.filter(r=>r.id!==newReq.id)]);
    await sendAppNotification({
      title: 'طلب جديد لربط سجل مالي بحساب طالب',
      message: `قدّم الطالب "${currentUser.fullName}" طلباً لربط حسابه بالسجل رقم (#${targetStu.studentNumber}) "${targetStu.fullName}". يرجى المراجعة والاعتماد من لوحة الإدارة.`,
      type: 'account_alert',
      targetAudience: 'admins',
      linkRoute: 'admin_dashboard',
    });

    return {
      success: true,
      message: `تم إرسال طلب ربط حسابك بالسجل رقم (#${targetStu.studentNumber}) "${targetStu.fullName}" إلى فريق التنظيم والإشراف للمراجعة والاعتماد.`,
    };
  };

  const approveFinancialLinkRequest = async (
    requestId: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!canManageFinances || !myPermissions.manage_students) {
      return {
        success: false,
        message: 'غير مصرح لك بالموافقة على طلبات ربط السجلات المالية.',
      };
    }

    const reqItem = financialLinkRequests.find((r) => r.id === requestId);
    if (!reqItem) {
      return { success: false, message: 'طلب الربط غير موجود.' };
    }

    const linkResult = await linkStudentToAccount(reqItem.targetScrubStudentId, {
      userId: reqItem.userId,
      email: reqItem.userEmail || '',
      fullName: reqItem.userName,
      phone: reqItem.userPhone,
    });

    if (!linkResult.success) {
      return linkResult;
    }

    const nowIso = new Date().toISOString();
    const updatedReq: FinancialLinkRequest = {
      ...reqItem,
      status: 'approved',
      reviewedAt: nowIso,
      reviewedBy: actorDisplayName,
    };

    setFinancialLinkRequests((prev) =>
      prev.map((r) => (r.id === requestId ? updatedReq : r))
    );

    if (auth.currentUser) {
      try {
        const cleanReq = Object.fromEntries(
          Object.entries(updatedReq).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'financial_link_requests', requestId), cleanReq, {
          merge: true,
        });
      } catch (e) {
        console.warn('Firestore approveFinancialLinkRequest notice:', e);
      }
    }

    await sendAppNotification({
      title: 'تمت الموافقة على طلب ربط سجلك المالي',
      message: `تم التحقق والموافقة على ربط حسابك الشخصي بالسجل المالي رقم (#${reqItem.targetStudentNumber}) "${reqItem.targetStudentName}". يمكنك الآن استعراض دفعاتك وإيصالاتك الرسمية من حسابك.`,
      type: 'financial_link_approved',
      targetAudience: 'user',
      targetUserId: reqItem.userId,
      linkRoute: 'graduate_dashboard',
    });

    return {
      success: true,
      message: `تمت الموافقة على الطلب وربط سجل "${reqItem.targetStudentName}" (#${reqItem.targetStudentNumber}) بحساب الطالب بنجاح!`,
    };
  };

  const rejectFinancialLinkRequest = async (
    requestId: string,
    reason?: string
  ): Promise<{ success: boolean; message: string }> => {
    if (!canManageFinances || !myPermissions.manage_students) {
      return {
        success: false,
        message: 'غير مصرح لك برفض طلبات ربط السجلات المالية.',
      };
    }

    const reqItem = financialLinkRequests.find((r) => r.id === requestId);
    if (!reqItem) {
      return { success: false, message: 'طلب الربط غير موجود.' };
    }

    const nowIso = new Date().toISOString();
    const updatedReq: FinancialLinkRequest = {
      ...reqItem,
      status: 'rejected',
      reviewedAt: nowIso,
      reviewedBy: actorDisplayName,
      rejectionReason: reason?.trim() || 'يرجى التأكد من مطابقة الاسم الثلاثي والتواصل مع المشرفين.',
    };

    setFinancialLinkRequests((prev) =>
      prev.map((r) => (r.id === requestId ? updatedReq : r))
    );

    if (auth.currentUser) {
      try {
        const cleanReq = Object.fromEntries(
          Object.entries(updatedReq).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'financial_link_requests', requestId), cleanReq, {
          merge: true,
        });
      } catch (e) {
        console.warn('Firestore rejectFinancialLinkRequest notice:', e);
      }
    }

    await sendAppNotification({
      title: 'تحديث بخصوص طلب ربط السجل المالي',
      message: `تعذر اعتماد طلب ربط السجل "${reqItem.targetStudentName}". السبب: ${updatedReq.rejectionReason}`,
      type: 'account_alert',
      targetAudience: 'user',
      targetUserId: reqItem.userId,
      linkRoute: 'graduate_dashboard',
    });

    return {
      success: true,
      message: `تم رفض طلب الربط للسجل "${reqItem.targetStudentName}" وإشعار الطالب.`,
    };
  };

  // =========================================================================
  // REQUIREMENT 4: STUDENT-INITIATED PAYMENT REQUEST ("تسديد المبلغ")
  // =========================================================================
  const submitStudentPaymentRequest = async (params: {
    amountIQD: number;
    paymentMethod: PaymentMethod;
    gatewayProvider?: 'cash_committee' | 'zaincash' | 'qicard' | 'switch_iraq';
    referenceCode?: string;
    notes?: string;
    idempotencyKey: string;
  }) => {
    const uid = firebaseUser?.uid || currentUser?.id;
    if (!uid || !currentUser) {
      return {
        success: false,
        message: 'يرجى تسجيل الدخول بحسابك أولاً لتقديم طلب تسديد.',
      };
    }

    const student = scrubStudents.find(
      (s) =>
        s.status === 'active' &&
        s.isLinkedToAccount &&
        (s.linkedUserId === uid || s.id === currentUser.linkedScrubStudentId)
    );

    if (!student) {
      return {
        success: false,
        message:
          'يرجى ربط حسابك بسجلك المالي أولاً عبر ميزة «العثور على سجلي المالي» قبل تسجيل دفعة مالية.',
      };
    }

    // Check idempotency key to prevent duplicate creation on double click
    const duplicateKey = studentPayments.find(
      (p) =>
        p.idempotencyKey &&
        p.idempotencyKey === params.idempotencyKey &&
        p.verificationStatus !== 'voided'
    );
    if (duplicateKey) {
      return {
        success: false,
        message: `تم إرسال هذا الطلب مسبقاً برقم مرجع (${duplicateKey.receiptNumber}). تم منع تكرار العملية تلقائياً.`,
      };
    }

    const amount = Math.floor(Number(params.amountIQD) || 0);
    const minAmount = eventConfig.paymentGatewayConfig?.minPaymentAmountIQD || 5000;
    if (amount <= 0) {
      return {
        success: false,
        message: 'يرجى إدخال مبلغ صحيح بالدينار العراقي.',
      };
    }

    if (amount > student.remainingBalanceIQD) {
      return {
        success: false,
        message: `المبلغ المدخل (${amount.toLocaleString()} د.ع) يتجاوز المبلغ المتبقي عليك (${student.remainingBalanceIQD.toLocaleString()} د.ع).`,
      };
    }

    if (amount < minAmount && amount < student.remainingBalanceIQD) {
      return {
        success: false,
        message: `الحد الأدنى للدفعة الواحدة هو ${minAmount.toLocaleString()} د.ع (أو كامل الرصيد المتبقي).`,
      };
    }

    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split('T')[0];
    const nowTime = new Date().toTimeString().substring(0, 5);
    const existingPays = studentPayments.filter(
      (p) => p.studentId === student.id && p.verificationStatus !== 'voided'
    );
    const seqCount = existingPays.length + 1;
    const receiptNumber = `REQ-${String(student.studentNumber).padStart(3, '0')}-${seqCount}-${Math.floor(100 + Math.random() * 900)}`;

    const paymentType =
      amount === student.remainingBalanceIQD
        ? 'final_settlement'
        : student.verifiedPaidIQD === 0
        ? 'initial_deposit'
        : 'installment';

    // CRITICAL SECURITY: Student-submitted payment is strictly 'pending' (isVerified: false) until verified by an admin/webhook
    const newPayment: StudentPayment = {
      id: `scrub-pay-req-${Date.now()}-${Math.random().toString(36).substring(2, 6)}`,
      studentId: student.id,
      studentNumber: student.studentNumber,
      studentName: student.fullName,
      linkedUserId: uid,
      amountIQD: amount,
      paymentType,
      paymentMethod: params.paymentMethod,
      gatewayProvider: params.gatewayProvider || 'cash_committee',
      receiptNumber,
      referenceCode:
        params.referenceCode?.trim() ||
        `STU-${Math.floor(100000 + Math.random() * 900000)}`,
      idempotencyKey: params.idempotencyKey,
      submittedByStudent: true,
      date: todayDate,
      time: nowTime,
      notes:
        params.notes?.trim() ||
        'طلب تسديد مقدم من حساب الطالب — بانتظار تدقيق وتأكيد لجنة التنظيم',
      isVerified: false,
      verificationStatus: 'pending',
      recordedBy: `${student.fullName} (طلب إلكتروني)`,
      recordedByUid: uid,
      createdAt: nowIso,
    };

    const updatedPayments = [newPayment, ...studentPayments];
    const updatedStudent = recalculateStudentFinancials(
      { ...student, updatedAt: nowIso },
      updatedPayments
    );

    setStudentPayments(updatedPayments);
    setScrubStudents((prev) =>
      prev.map((s) => (s.id === student.id ? updatedStudent : s))
    );

    if (auth.currentUser) {
      try {
        const cleanPay = Object.fromEntries(
          Object.entries(newPayment).filter(([_, v]) => v !== undefined)
        );
        const cleanStu = Object.fromEntries(
          Object.entries(updatedStudent).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'student_payments', newPayment.id), cleanPay);
        await setDoc(doc(db, 'scrub_students', updatedStudent.id), cleanStu, {
          merge: true,
        });
      } catch (e) {
        console.warn('Firestore submitStudentPaymentRequest notice:', e);
      }
    }

    await sendAppNotification({
      title: 'طلب تسديد مالي جديد قيد المراجعة',
      message: `أرسل الطالب "${student.fullName}" (#${student.studentNumber}) طلب تسديد بمبلغ ${amount.toLocaleString()} د.ع برقم (${receiptNumber}). يرجى التحقق من الاستلام واعتماد الوصل.`,
      type: 'payment_status',
      targetAudience: 'admins',
      linkRoute: 'admin_dashboard',
    });

    return {
      success: true,
      message: `تم تسجيل طلب الدفعة بمبلغ ${amount.toLocaleString()} د.ع بحالة «قيد الانتظار» برقم (${receiptNumber}). سيتم تحديث رصيدك الموثق فور مراجعة وتأكيد اللجنة.`,
      payment: newPayment,
    };
  };

  // =========================================================================
  // REQUIREMENT 5: PERSONAL GRADUATION STUDIO SAVED DESIGNS
  // =========================================================================
  const saveStudioDesign = async (
    designData: Omit<SavedStudioDesign, 'id' | 'userId' | 'userName' | 'createdAt'>
  ) => {
    const uid = firebaseUser?.uid || currentUser?.id;
    if (!uid || !currentUser) {
      return {
        success: false,
        message: 'يرجى تسجيل الدخول بحسابك لحفظ التصاميم في ملفك الشخصي.',
      };
    }

    const newDesign: SavedStudioDesign = {
      ...designData,
      id: `design-${uid.slice(0, 6)}-${Date.now()}`,
      userId: uid,
      userName: currentUser.fullName,
      createdAt: new Date().toISOString(),
    };

    LocalStorageManager.saveStudioDesign(newDesign);
    setSavedDesigns(LocalStorageManager.getSavedStudioDesigns());

    if (auth.currentUser) {
      try {
        const cleanDesign = Object.fromEntries(
          Object.entries(newDesign).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'saved_designs', newDesign.id), cleanDesign);
      } catch (e) {
        console.warn('Firestore saveStudioDesign notice:', e);
      }
    }

    return {
      success: true,
      message: 'تم حفظ التصميم بجودة عالية في قسم «تصاميمي المحفوظة» داخل حسابك!',
      design: newDesign,
    };
  };

  const deleteStudioDesign = async (designId: string) => {
    const uid = firebaseUser?.uid || currentUser?.id;
    if (!uid) {
      return { success: false, message: 'غير مصرح لك بحذف هذا التصميم.' };
    }

    LocalStorageManager.deleteStudioDesign(uid, designId);
    setSavedDesigns(LocalStorageManager.getSavedStudioDesigns());

    if (auth.currentUser) {
      try {
        await deleteDoc(doc(db, 'saved_designs', designId));
      } catch (e) {
        console.warn('Firestore deleteStudioDesign notice:', e);
      }
    }

    return {
      success: true,
      message: 'تم حذف التصميم من حسابك الشخصي.',
    };
  };

  // =========================================================================
  // REQUIREMENT 2.12: PERSONAL ACCOUNT SETTINGS
  // =========================================================================
  const updateMyProfileSettings = async (params: {
    fullName: string;
    preferredTitle: 'nurse_m' | 'nurse_f';
    phone?: string;
    avatarUrl?: string;
  }) => {
    const uid = firebaseUser?.uid || currentUser?.id;
    if (!uid || !currentUser) {
      return {
        success: false,
        message: 'يرجى تسجيل الدخول أولاً لتحديث إعدادات الحساب.',
      };
    }

    const cleanName = params.fullName.trim();
    if (!cleanName || cleanName.length < 3) {
      return {
        success: false,
        message: 'يرجى إدخال الاسم الثلاثي بشكل صحيح.',
      };
    }

    const prefix = params.preferredTitle === 'nurse_f' ? 'الممرضة' : 'الممرض';
    const displayTitle = `${prefix} ${cleanName}`;

    await updateMyDisplayName(cleanName);

    setGraduates((prev) => {
      const exists = prev.some((g) => g.id === uid);
      if (exists) {
        return prev.map((g) =>
          g.id === uid
            ? {
                ...g,
                fullName: cleanName,
                preferredTitle: params.preferredTitle,
                displayTitle,
                phone: params.phone?.trim() ?? g.phone,
                avatarUrl: params.avatarUrl ?? g.avatarUrl,
              }
            : g
        );
      }
      const newGrad: Graduate = {
        ...currentUser,
        id: uid,
        fullName: cleanName,
        preferredTitle: params.preferredTitle,
        displayTitle,
        phone: params.phone?.trim() || currentUser.phone || '',
        avatarUrl: params.avatarUrl || currentUser.avatarUrl,
      };
      return [newGrad, ...prev];
    });

    if (auth.currentUser) {
      try {
        await setDoc(
          doc(db, 'graduates', uid),
          {
            id: uid,
            fullName: cleanName,
            preferredTitle: params.preferredTitle,
            displayTitle,
            phone: params.phone?.trim() || currentUser.phone || '',
            avatarUrl: params.avatarUrl || currentUser.avatarUrl || null,
            updatedAt: new Date().toISOString(),
          },
          { merge: true }
        );
      } catch (e) {
        console.warn('Firestore updateMyProfileSettings notice:', e);
      }
    }

    return {
      success: true,
      message: 'تم حفظ إعدادات حسابك الشخصي بنجاح!',
    };
  };

  const openReceipt = (transaction: PaymentTransaction) => {
    setActiveReceipt(transaction);
  };

  const closeReceipt = () => {
    setActiveReceipt(null);
  };

  // =========================================================================
  // GRANULAR SUPERVISOR PERMISSIONS MANAGEMENT (Requirement 12 & 13)
  // =========================================================================
  const updateSupervisorPermissions = async (params: {
    targetUserId: string;
    targetName: string;
    targetEmail?: string;
    permissions: SupervisorPermissions;
  }) => {
    const res = await updateSupervisorPermissionsBySiteManager({
      ...params,
      actorUid: firebaseUser?.uid || 'super_admin_root',
      actorName: actorDisplayName,
      actorEmail: firebaseUser?.email || BOOTSTRAP_ADMIN_EMAIL,
      isActorSuperAdmin: isSuperAdmin,
    });
    if (res.success) {
      await refreshSupervisors();
      setAuditLogs(LocalStorageManager.getAuditLogs());
    }
    return res;
  };

  // =========================================================================
  // SUPERQI RECEIPT SUBMISSION, AI ANALYSIS & APPROVAL (Requirements 2-7, 13)
  // =========================================================================
  const submitSuperQiReceipt = async (params: {
    studentId: string;
    studentNumber?: number;
    studentName: string;
    submittedRawName: string;
    identityConfirmed: boolean;
    requestAnalysis?: boolean;
    eventTarget?: PaymentEventTarget;
    amountIQD: number;
    transactionReference?: string;
    transactionDate?: string;
    notes?: string;
    file: File;
  }) => {
    const result = await submitSuperQiReceiptRequest({
      ...params,
      submitterUid: firebaseUser?.uid || currentUser?.id,
      submitterEmail: firebaseUser?.email || currentUser?.email,
      existingSubmissions: receiptSubmissions,
      existingPayments: studentPayments,
    });

    if (result.success && result.submission) {
      setReceiptSubmissions((prev) => [
        result.submission!,
        ...prev.filter((s) => s.id !== result.submission!.id),
      ]);

      await recordSystemAuditLog({
        action: 'إرسال وصل دفع عبر SuperQi للمراجعة',
        performedBy: params.studentName,
        actorUid: firebaseUser?.uid || 'visitor-student',
        actorEmail: firebaseUser?.email || '',
        actorRole: 'student',
        details: `تم إرسال وصل تحويل عبر SuperQi للطالب «${params.studentName}» بمبلغ (${params.amountIQD.toLocaleString('en-US')} د.ع) برقم مرجع (${params.transactionReference || 'غير محدد'}). نتيجة الفحص الأولي: [${result.submission.aiAnalysis?.classification || 'يحتاج إلى مراجعة المشرف'}]. الرصيد لم يتغير بانتظار اعتماد المشرف المخوّل.`,
        entityType: 'student_payment',
      });
      setAuditLogs(LocalStorageManager.getAuditLogs());

      await sendAppNotification({
        title: 'وصل دفع SuperQi جديد بانتظار المراجعة',
        message: `أرسل الطالب «${params.studentName}» وصل تحويل بمبلغ ${params.amountIQD.toLocaleString('en-US')} د.ع. يرجى من المشرف المخوّل مراجعة الوصل والتحقق من وصول المبلغ.`,
        type: 'payment_status',
        targetAudience: 'admins',
        linkRoute: 'admin_dashboard',
      });
    }

    return result;
  };

  const approveSuperQiReceipt = async (params: {
    submissionId: string;
    targetStudentIdOverride?: string;
    reviewNote?: string;
  }): Promise<{ success: boolean; message: string }> => {
    if (!isSuperAdmin && !myPermissions.approve_reject_payments) {
      return {
        success: false,
        message: 'غير مصرح لك بالموافقة على الدفعات أو تحديث الأرصدة المالية.',
      };
    }

    const sub = receiptSubmissions.find((s) => s.id === params.submissionId);
    if (!sub) {
      return {
        success: false,
        message: 'لم يتم العثور على طلب الوصل المحدد.',
      };
    }

    // Strict Idempotency Guard: prevent double approval on repeated clicks
    if (
      sub.status === 'approved' ||
      sub.approvedPaymentId ||
      inFlightReceiptApprovalRef.current.has(sub.id) ||
      studentPayments.some(
        (p) =>
          p.idempotencyKey === sub.idempotencyKey &&
          p.verificationStatus !== 'voided'
      )
    ) {
      return {
        success: false,
        message:
          'تم اعتماد هذا الوصل مسبقاً وإضافة مبلغه إلى حساب الطالب؛ يمنع النظام احتساب العملية نفسها مرتين.',
      };
    }

    const resolvedStudentId =
      params.targetStudentIdOverride?.trim() || sub.studentId;
    const student = scrubStudents.find(
      (s) => s.id === resolvedStudentId && s.status === 'active'
    );

    if (!student) {
      return {
        success: false,
        message:
          'يرجى تحديد سجل الطالب الصحيح من القائمة أولاً قبل اعتماد الدفعة وتحديث الرصيد.',
      };
    }

    // Also check if the transaction reference was already used in another verified payment
    const cleanRef = (
      sub.transactionReference ||
      sub.aiAnalysis?.extractedReferenceNumber ||
      ''
    ).trim();
    if (cleanRef.length >= 4) {
      const duplicateRefPayment = studentPayments.find(
        (p) =>
          p.verificationStatus === 'verified' &&
          p.isVerified &&
          (p.referenceCode.toLowerCase() === cleanRef.toLowerCase() ||
            p.receiptNumber.toLowerCase() === cleanRef.toLowerCase())
      );
      if (duplicateRefPayment) {
        return {
          success: false,
          message: `رقم العملية (${cleanRef}) مسجل ومعتمد مسبقاً في دفعة الطالب «${duplicateRefPayment.studentName}» (#${duplicateRefPayment.receiptNumber}). تم منع تكرار احتساب العملية.`,
        };
      }
    }

    inFlightReceiptApprovalRef.current.add(sub.id);
    try {
      const nowIso = new Date().toISOString();
      const payDate = sub.transactionDate || nowIso.split('T')[0];
      const payTime = new Date().toTimeString().substring(0, 5);
      const paymentId = `scrub-pay-sqi-${sub.id}`;
      const receiptNumber =
        cleanRef ||
        `SQI-${String(student.studentNumber).padStart(3, '0')}-${Date.now().toString().slice(-5)}`;

      const {paid:prevPaid,due:prevRemaining}=balance(student,sub.eventTarget,eventConfig.officialGradFeeIQD);
      let result:ReturnType<typeof balance>;
      const newVerifiedPayment: StudentPayment = {
        id: paymentId,
        studentId: student.id,
        studentNumber: student.studentNumber,
        studentName: student.fullName,
        linkedUserId: student.linkedUserId || sub.submitterUid,
        eventTarget: sub.eventTarget || 'scrub_night',
        amountIQD: sub.amountIQD,
        paymentType:
          prevPaid + sub.amountIQD >= student.totalFeeIQD
            ? 'final_settlement'
            : prevPaid === 0
            ? 'initial_deposit'
            : 'installment',
        paymentMethod: 'superqi',
        gatewayProvider: 'qicard',
        receiptNumber,
        referenceCode: cleanRef || receiptNumber,
        idempotencyKey: sub.idempotencyKey,
        submittedByStudent: true,
        date: payDate,
        time: payTime,
        notes:
          params.reviewNote?.trim() ||
          `دفعة SuperQi معتمدة (بطاقة ${sub.recipientCardNumber})${sub.notes ? ` — ${sub.notes}` : ''}`,
        isVerified: true,
        verificationStatus: 'verified',
        recordedBy: actorDisplayName,
        recordedByUid: firebaseUser?.uid,
        verifiedBy: actorDisplayName,
        verifiedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      };

      const updatedSub: PaymentReceiptSubmission = {
        ...sub,
        studentId: student.id,
        studentNumber: student.studentNumber,
        studentName: student.fullName,
        identityConfirmed: true,
        status: 'approved',
        approvedPaymentId: paymentId,
        reviewedByUid: firebaseUser?.uid || 'super_admin_root',
        reviewedByName: actorDisplayName,
        reviewedAt: nowIso,
        reviewNote: params.reviewNote?.trim() || 'تم التحقق من وصول المبلغ واعتماد الدفعة',
        updatedAt: nowIso,
      };

      try {

        const saved=await approveOnce(db,updatedSub,newVerifiedPayment,eventConfig.officialGradFeeIQD);
        result=balance(saved.student,sub.eventTarget,eventConfig.officialGradFeeIQD);
        setStudentPayments(prev=>[saved.payment,...prev.filter(p=>p.id!==saved.payment.id)]);
        setScrubStudents(prev=>prev.map(s=>s.id===student.id?saved.student:s));
        setReceiptSubmissions(prev=>prev.map(r=>r.id===sub.id?updatedSub:r));
        syncLinkedGraduateBalance(saved.student);
      } catch {
        return {success:false,message:'لم يُعتمد الوصل. راجع السجل المرتبط والرصيد والتكرار والاتصال.'};
      }

      await recordSystemAuditLog({
        action: 'اعتماد وصل دفع SuperQi وتحديث الرصيد المالي',
        performedBy: actorDisplayName,
        actorUid: firebaseUser?.uid,
        actorEmail: firebaseUser?.email || '',
        actorRole: isSuperAdmin ? 'super_admin' : 'moderator',
        details: `اعتمد المشرف «${actorDisplayName}» وصل دفع SuperQi للطالب «${student.fullName}» (ت: ${student.studentNumber}) بمبلغ (${sub.amountIQD.toLocaleString('en-US')} د.ع) برقم مرجع (${receiptNumber}). المبلغ المدفوع قبل الاعتماد: (${prevPaid.toLocaleString('en-US')} د.ع) -> بعد الاعتماد: (${result.paid.toLocaleString('en-US')} د.ع) | المتبقي قبل: (${prevRemaining.toLocaleString('en-US')} د.ع) -> المتبقي بعد: (${result.due.toLocaleString('en-US')} د.ع).`,
        entityType: 'student_payment',
      });
      setAuditLogs(LocalStorageManager.getAuditLogs());

      return {
        success: true,
        message: `تم اعتماد دفعة الطالب «${student.fullName}» بمبلغ ${sub.amountIQD.toLocaleString('en-US')} د.ع بنجاح! أصبح إجمالي المدفوع (${result.paid.toLocaleString('en-US')} د.ع) والمتبقي (${result.due.toLocaleString('en-US')} د.ع).`,
      };
    } finally {
      inFlightReceiptApprovalRef.current.delete(sub.id);
    }
  };

  const rejectSuperQiReceipt = async (params: {
    submissionId: string;
    reason: string;
  }): Promise<{ success: boolean; message: string }> => {
    if (!isSuperAdmin && !myPermissions.approve_reject_payments) {
      return {
        success: false,
        message: 'غير مصرح لك برفض أو مراجعة طلبات الدفع.',
      };
    }

    const sub = receiptSubmissions.find((s) => s.id === params.submissionId);
    if (!sub) {
      return { success: false, message: 'لم يتم العثور على طلب الوصل.' };
    }
    if (sub.status === 'approved') {
      return {
        success: false,
        message: 'لا يمكن رفض وصل تم اعتماده مسبقاً؛ يرجى استخدام خيار إلغاء الدفعة من السجل المالي عند الضرورة.',
      };
    }

    const cleanReason =
      params.reason.trim() || 'لم يتم التأكد من مطابقة بيانات الوصل أو وصول الحوالة.';
    const nowIso = new Date().toISOString();

    const updatedSub: PaymentReceiptSubmission = {
      ...sub,
      status: 'rejected',
      reviewedByUid: firebaseUser?.uid || 'super_admin_root',
      reviewedByName: actorDisplayName,
      reviewedAt: nowIso,
      rejectionReason: cleanReason,
      updatedAt: nowIso,
    };

    try {
      const ref=doc(db,'payment_receipt_submissions',sub.id);
      await runTransaction(db,async tx=>{
        const prior=await tx.get(ref);
        if(prior.data()?.status!=='pending_review')throw Error('changed');
        tx.update(ref,{status:'rejected',reviewedByUid:updatedSub.reviewedByUid,reviewedByName:actorDisplayName,reviewedAt:nowIso,rejectionReason:cleanReason,updatedAt:nowIso});
      });
      setReceiptSubmissions(prev=>prev.map(r=>r.id===sub.id?updatedSub:r));
    } catch {return {success:false,message:'تعذّر تأكيد الرفض، حدّث السجل وحاول مجدداً.'}}

    await recordSystemAuditLog({
      action: 'رفض طلب وصل دفع SuperQi',
      performedBy: actorDisplayName,
      actorUid: firebaseUser?.uid,
      actorEmail: firebaseUser?.email || '',
      actorRole: isSuperAdmin ? 'super_admin' : 'moderator',
      details: `قام المشرف «${actorDisplayName}» برفض وصل دفع للطالب «${sub.studentName}» بمبلغ (${sub.amountIQD.toLocaleString('en-US')} د.ع). السبب: ${cleanReason}. لم يطرأ أي تغيير على رصيد الطالب.`,
      entityType: 'student_payment',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم رفض طلب الوصل الخاص بالطالب «${sub.studentName}» مع بقاء الرصيد المالي دون تغيير.`,
    };
  };

  const reanalyzeSuperQiReceipt = async (
    submissionId: string
  ): Promise<{
    success: boolean;
    message: string;
    analysis?: ReceiptAiAnalysisResult;
  }> => {
    if (!isSuperAdmin && !myPermissions.analyze_receipts) {
      return {
        success: false,
        message: 'غير مصرح لك بتحليل الوصولات المالية.',
      };
    }

    const sub = receiptSubmissions.find((s) => s.id === submissionId);
    if (!sub) {
      return { success: false, message: 'لم يتم العثور على الوصل المطلوب.' };
    }

    if(!sub.analysisConsent) return {success:false,message:'الطالب لم يوافق على إرسال الصورة للتحليل الخارجي. راجع الوصل يدوياً.'};
    const vaultLoaded = await loadAuthorizedReceiptBlobUrl({
      vaultReceiptId: sub.vaultReceiptId,
      submissionId: sub.id,
      viewerUid: firebaseUser?.uid,
      viewerIsSuperAdmin: isSuperAdmin,
      viewerPermissions: {
        ...myPermissions,
        view_financial_receipts: true,
      },
      submitterUid: sub.submitterUid,
    });

    if (!vaultLoaded.allowed || !vaultLoaded.blobUrl) {
      return {
        success: false,
        message: vaultLoaded.error || 'تعذر الوصول إلى صورة الوصل للتحليل.',
      };
    }

    try {
      const resp = await fetch(vaultLoaded.blobUrl);
      const blob = await resp.blob();
      const base64DataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });

      const existingRefs: string[] = [];
      for (const p of studentPayments) {
        if (p.verificationStatus !== 'voided') {
          if (p.referenceCode) existingRefs.push(p.referenceCode);
          if (p.receiptNumber) existingRefs.push(p.receiptNumber);
        }
      }
      for (const other of receiptSubmissions) {
        if (other.id !== sub.id && other.status !== 'rejected' && other.transactionReference) {
          existingRefs.push(other.transactionReference);
        }
      }

      const isDupHash = receiptSubmissions.some(
        (other) =>
          other.id !== sub.id &&
          other.status !== 'rejected' &&
          other.imageSha256 === sub.imageSha256
      );

      const newAnalysis = await analyzeReceiptImageWithAI({
        imageDataUrl: base64DataUrl,
        mimeType: sub.imageMimeType || 'image/jpeg',
        expectedAmountIQD: sub.amountIQD,
        studentName: sub.studentName,
        submittedReference: sub.transactionReference,
        submittedDate: sub.transactionDate,
        existingReferences: existingRefs,
        isDuplicateImageHash: isDupHash,
      });

      const updatedSub: PaymentReceiptSubmission = {
        ...sub,
        aiAnalysis: newAnalysis,
        updatedAt: new Date().toISOString(),
      };

      const updatedList = receiptSubmissions.map((item) =>
        item.id === sub.id ? updatedSub : item
      );
      setReceiptSubmissions(updatedList);
      saveLocalReceiptSubmissions(updatedList);

      try {
        const cleanSub = Object.fromEntries(
          Object.entries(updatedSub).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'payment_receipt_submissions', updatedSub.id), cleanSub, {
          merge: true,
        });
      } catch (e) {
        console.warn('[reanalyzeSuperQiReceipt] Firestore notice:', e);
      }

      return {
        success: true,
        message: `تم تحديث تحليل الوصل بالذكاء الاصطناعي: «${newAnalysis.classification}»`,
        analysis: newAnalysis,
      };
    } finally {
      URL.revokeObjectURL(vaultLoaded.blobUrl);
    }
  };

  // =========================================================================
  // ADMINISTRATIVE FINANCIAL ADJUSTMENTS & SETTLEMENTS (Requirements 9 & 11)
  // =========================================================================
  const applyStudentFinancialAdjustment = async (params: {
    studentId: string;
    newTotalFeeIQD: number;
    newPaidIQD: number;
    newRemainingIQD: number;
    newPaymentStatus?: PaymentStatus;
    reason: string;
    adminNotes?: string;
  }): Promise<{ success: boolean; message: string }> => {
    if (!isSuperAdmin && !myPermissions.edit_financial_amounts) {
      return {
        success: false,
        message: 'غير مصرح لك بتعديل المبالغ المالية أو إنشاء تسويات إدارية.',
      };
    }

    const student = scrubStudents.find((s) => s.id === params.studentId);
    if (!student) {
      return { success: false, message: 'لم يتم العثور على سجل الطالب.' };
    }

    const cleanReason = params.reason.trim();
    if (!cleanReason || cleanReason.length < 3) {
      return {
        success: false,
        message: 'يرجى كتابة سبب التعديل أو التسوية المالية لتوثيقه في السجل الرسمي.',
      };
    }

    const targetTotalFee = Math.max(0, Math.round(Number(params.newTotalFeeIQD) || 0));
    const targetPaid = Math.max(0, Math.round(Number(params.newPaidIQD) || 0));
    const targetRemaining = Math.max(0, Math.round(Number(params.newRemainingIQD) || 0));

    if (targetPaid > targetTotalFee) {
      return {
        success: false,
        message: 'المبلغ المدفوع لا يمكن أن يتجاوز المبلغ الإجمالي المطلوب.',
      };
    }

    const prevTotalFee = student.totalFeeIQD;
    const prevPaid = student.verifiedPaidIQD;
    const prevRemaining = student.remainingBalanceIQD;
    const nowIso = new Date().toISOString();
    const todayDate = nowIso.split('T')[0];
    const nowTime = new Date().toTimeString().substring(0, 5);

    const updatedPaymentsList = [...studentPayments];
    const modifiedPaymentDocs: StudentPayment[] = [];

    // 1. If targetPaid differs from prevPaid, record an official ledger transaction so the sum of verified payments matches targetPaid without deleting old history
    const paidDelta = targetPaid - prevPaid;
    if (paidDelta > 0) {
      const adjPayId = `scrub-pay-adj-${Date.now()}-${student.studentNumber}`;
      const adjPay: StudentPayment = {
        id: adjPayId,
        studentId: student.id,
        studentNumber: student.studentNumber,
        studentName: student.fullName,
        linkedUserId: student.linkedUserId,
        amountIQD: paidDelta,
        paymentType: targetPaid >= targetTotalFee ? 'final_settlement' : 'installment',
        paymentMethod: 'cash',
        receiptNumber: `ADJ-${student.studentNumber}-${Date.now().toString().slice(-4)}`,
        referenceCode: `SETTLE-${Date.now().toString().slice(-5)}`,
        date: todayDate,
        time: nowTime,
        notes: `دفعة/تعديل مالي إداري بواسطة ${actorDisplayName} — السبب: ${cleanReason}`,
        isVerified: true,
        verificationStatus: 'verified',
        recordedBy: actorDisplayName,
        recordedByUid: firebaseUser?.uid,
        verifiedBy: actorDisplayName,
        verifiedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      updatedPaymentsList.unshift(adjPay);
      modifiedPaymentDocs.push(adjPay);
    } else if (paidDelta < 0) {
      // Reduce verified amounts proportionally or mark excess as adjusted while keeping audit history intact
      let remainingToReduce = Math.abs(paidDelta);
      for (let i = 0; i < updatedPaymentsList.length && remainingToReduce > 0; i++) {
        const p = updatedPaymentsList[i];
        if (
          p.studentId === student.id &&
          p.isVerified &&
          p.verificationStatus === 'verified' &&
          p.amountIQD > 0
        ) {
          if (p.amountIQD <= remainingToReduce) {
            remainingToReduce -= p.amountIQD;
            const voidedPay: StudentPayment = {
              ...p,
              isVerified: false,
              verificationStatus: 'voided',
              notes: `${p.notes || ''} | [تعديل إداري بواسطة ${actorDisplayName}: ${cleanReason}]`,
              updatedAt: nowIso,
            };
            updatedPaymentsList[i] = voidedPay;
            modifiedPaymentDocs.push(voidedPay);
          } else {
            const reducedPay: StudentPayment = {
              ...p,
              amountIQD: p.amountIQD - remainingToReduce,
              notes: `${p.notes || ''} | [تعديل المبلغ من ${p.amountIQD.toLocaleString('en-US')} إلى ${(p.amountIQD - remainingToReduce).toLocaleString('en-US')} بواسطة ${actorDisplayName}: ${cleanReason}]`,
              updatedAt: nowIso,
            };
            remainingToReduce = 0;
            updatedPaymentsList[i] = reducedPay;
            modifiedPaymentDocs.push(reducedPay);
          }
        }
      }
    }

    // 2. Enforce exact equation: Remaining = TotalFee - VerifiedPaid - SettlementAdjustment
    const standardRemaining = Math.max(0, targetTotalFee - targetPaid);
    const settlementAdjustmentIQD = Math.max(0, standardRemaining - targetRemaining);

    const updatedStudentBase: ScrubStudent = {
      ...student,
      totalFeeIQD: targetTotalFee,
      settlementAdjustmentIQD,
      notes: params.adminNotes !== undefined ? params.adminNotes.trim() : student.notes,
      updatedAt: nowIso,
    };

    const recalculated = recalculateStudentFinancials(
      updatedStudentBase,
      updatedPaymentsList
    );

    const finalStudent: ScrubStudent = params.newPaymentStatus
      ? { ...recalculated, paymentStatus: params.newPaymentStatus }
      : recalculated;

    // 3. Record immutable FinancialSettlementRecord in /financial_settlements
    const settlementRecord: FinancialSettlementRecord = {
      id: `settle-${Date.now()}-${student.studentNumber}`,
      studentId: student.id,
      studentNumber: student.studentNumber,
      studentName: student.fullName,
      previousTotalFeeIQD: prevTotalFee,
      newTotalFeeIQD: finalStudent.totalFeeIQD,
      previousPaidIQD: prevPaid,
      newPaidIQD: finalStudent.verifiedPaidIQD,
      previousRemainingIQD: prevRemaining,
      newRemainingIQD: finalStudent.remainingBalanceIQD,
      settlementDeltaIQD: settlementAdjustmentIQD,
      reason: cleanReason,
      performedBy: actorDisplayName,
      performedByUid: firebaseUser?.uid || 'super_admin_root',
      performedByEmail: firebaseUser?.email || '',
      createdAt: nowIso,
    };

    const nextSettlements = [settlementRecord, ...financialSettlements];
    setFinancialSettlements(nextSettlements);
    saveLocalFinancialSettlements(nextSettlements);
    setStudentPayments(updatedPaymentsList);
    setScrubStudents((prev) =>
      prev.map((s) => (s.id === student.id ? finalStudent : s))
    );
    syncLinkedGraduateBalance(finalStudent);

    try {
      const batch = writeBatch(db);
      const cleanStu = Object.fromEntries(
        Object.entries(finalStudent).filter(([_, v]) => v !== undefined)
      );
      batch.set(doc(db, 'scrub_students', finalStudent.id), cleanStu, { merge: true });
      const cleanSettle = Object.fromEntries(
        Object.entries(settlementRecord).filter(([_, v]) => v !== undefined)
      );
      batch.set(doc(db, 'financial_settlements', settlementRecord.id), cleanSettle);
      for (const mp of modifiedPaymentDocs) {
        const cleanPay = Object.fromEntries(
          Object.entries(mp).filter(([_, v]) => v !== undefined)
        );
        batch.set(doc(db, 'student_payments', mp.id), cleanPay, { merge: true });
      }
      await batch.commit();
    } catch (e) {
      console.warn('[applyStudentFinancialAdjustment] Firestore sync notice:', e);
    }

    await recordSystemAuditLog({
      action: 'تعديل مالي وتسوية إدارية مسجلة لطالب',
      performedBy: actorDisplayName,
      actorUid: firebaseUser?.uid,
      actorEmail: firebaseUser?.email || '',
      actorRole: isSuperAdmin ? 'super_admin' : 'moderator',
      details: `قام «${actorDisplayName}» بتحديث السجل المالي للطالب «${student.fullName}» (ت: ${student.studentNumber}). الإجمالي المطلوب: [${prevTotalFee.toLocaleString('en-US')} -> ${finalStudent.totalFeeIQD.toLocaleString('en-US')} د.ع] | المدفوع المعتمد: [${prevPaid.toLocaleString('en-US')} -> ${finalStudent.verifiedPaidIQD.toLocaleString('en-US')} د.ع] | المتبقي: [${prevRemaining.toLocaleString('en-US')} -> ${finalStudent.remainingBalanceIQD.toLocaleString('en-US')} د.ع]${settlementAdjustmentIQD > 0 ? ` (تسوية إدارية: ${settlementAdjustmentIQD.toLocaleString('en-US')} د.ع)` : ''}. السبب: ${cleanReason}.`,
      entityType: 'scrub_student',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم حفظ التعديل المالي والتسوية الإدارية للطالب «${student.fullName}» بنجاح! (المدفوع: ${finalStudent.verifiedPaidIQD.toLocaleString('en-US')} د.ع | المتبقي: ${finalStudent.remainingBalanceIQD.toLocaleString('en-US')} د.ع).`,
    };
  };

  // =========================================================================
  // MODULE 1 & MODULE 9: SMART BULK STUDENT IMPORT EXECUTION
  // =========================================================================
  const executeBulkStudentImport = async (
    confirmedRows: BulkStudentParsedRow[]
  ) => {
    if (!canManageFinances && !isSuperAdmin) {
      return {
        success: false,
        message: 'غير مصرح لك بتنفيذ الإضافة الجماعية للطلاب.',
        addedCount: 0,
        updatedCount: 0,
        skippedCount: 0,
        paymentsRecordedCount: 0,
        totalAddedAmountIQD: 0,
      };
    }

    const res = await executeSmartBulkStudentImport({
      confirmedRows,
      existingStudents: scrubStudents,
      existingPayments: studentPayments,
      actorName: actorDisplayName,
      actorUid: firebaseUser?.uid,
    });

    setScrubStudents(res.students);
    setStudentPayments(res.studentPayments);
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: res.success,
      message: res.message,
      addedCount: res.addedCount,
      updatedCount: res.updatedCount,
      skippedCount: res.skippedCount,
      paymentsRecordedCount: res.paymentsRecordedCount,
      totalAddedAmountIQD: res.totalAddedAmountIQD,
    };
  };

  // =========================================================================
  // MODULE 11: COMPLETE STUDENT PROFILE UPDATE
  // =========================================================================
  const updateCompleteStudentProfile = async (
    studentId: string,
    updates: Partial<ScrubStudent>
  ): Promise<{ success: boolean; message: string; student?: ScrubStudent }> => {
    if (!canManageFinances && !isSuperAdmin && !isModerator) {
      return {
        success: false,
        message: 'غير مصرح لك بتعديل الملف الشامل للطالب.',
      };
    }

    const existing = scrubStudents.find((s) => s.id === studentId);
    if (!existing) {
      return { success: false, message: 'سجل الطالب غير موجود.' };
    }

    const newFullName =
      updates.fullName !== undefined ? updates.fullName.trim() : existing.fullName;
    if (!newFullName || newFullName.length < 2) {
      return { success: false, message: 'اسم الطالب غير صالح.' };
    }

    const normName = normalizeArabicName(newFullName);
    const conflict = scrubStudents.find(
      (s) =>
        s.id !== studentId &&
        s.status === 'active' &&
        normalizeArabicName(s.fullName) === normName
    );
    if (conflict) {
      return {
        success: false,
        message: `يوجد طالب آخر بنفس الاسم الكامل "${conflict.fullName}" برقم (#${conflict.studentNumber}).`,
      };
    }

    const nowIso = new Date().toISOString();
    const mergedStudent = recalculateStudentFinancials(
      {
        ...existing,
        ...updates,
        id: existing.id,
        studentNumber: existing.studentNumber,
        fullName: newFullName,
        normalizedName: normName,
        updatedAt: nowIso,
      },
      studentPayments
    );

    setScrubStudents((prev) => {
      const next = prev.map((s) => (s.id === studentId ? mergedStudent : s));
      ScrubStudentStorage.saveStudents(next);
      return next;
    });
    syncLinkedGraduateBalance(mergedStudent);

    if (auth.currentUser) {
      try {
        const cleanStu = Object.fromEntries(
          Object.entries(mergedStudent).filter(([_, v]) => v !== undefined)
        );
        await setDoc(doc(db, 'scrub_students', studentId), cleanStu, {
          merge: true,
        });
      } catch (e) {
        console.warn('Firestore updateCompleteStudentProfile notice:', e);
      }
    }

    await recordSystemAuditLog({
      action: 'تحديث الملف الشامل للطالب (بيانات الطلاب)',
      performedBy: actorDisplayName,
      actorUid: firebaseUser?.uid,
      studentId: mergedStudent.id,
      studentName: mergedStudent.fullName,
      operationCategory: 'student_edited',
      details: `تم تحديث بيانات الملف الشامل للطالب رقم (#${mergedStudent.studentNumber}) "${mergedStudent.fullName}" (الشعبة: ${mergedStudent.section || '-'} | الوشاح: ${mergedStudent.sashText || '-'}).`,
      affectedCount: 1,
      entityType: 'scrub_student',
    });
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم حفظ تحديثات الملف الشامل للطالب «${mergedStudent.fullName}» بنجاح.`,
      student: mergedStudent,
    };
  };

  // =========================================================================
  // MODULES 3 & 4: THREE-TIER ANNOUNCEMENTS & TELEGRAM BOT INTEGRATION
  // =========================================================================

  // Real-time listeners for announcements, telegram_subscriptions, and notification_logs
  useEffect(() => {
    const unsubAnn = onSnapshot(
      isModerator?collection(db,'announcements'):query(collection(db,'announcements'),where('status','==','published'),where('audienceType','in',firebaseUser?['general','students']:['general'])),
      (snap) => {
        if (snap.empty) return;
        const remoteAnns = snap.docs.map((d) =>
          normalizeAnnouncement({ ...(d.data() as any), id: d.id })
        );
        setAnnouncements((prev) => {
          const map = new Map<string, Announcement>();
          prev.forEach((a) => map.set(a.id, a));
          remoteAnns.forEach((a) => map.set(a.id, a));
          const merged = Array.from(map.values()).sort((a, b) =>
            (b.createdAt || b.date || b.publishedAt || '').localeCompare(
              a.createdAt || a.date || a.publishedAt || ''
            )
          );
          TelegramAndAnnouncementsStorage.saveAnnouncements(merged);
          return merged;
        });
      },
      () => {}
    );

    let unsubSubs = () => {};
    let unsubLogs = () => {};

    if (auth.currentUser && isSuperAdmin) {
      unsubSubs = onSnapshot(
        collection(db, 'telegram_subscriptions'),
        (snap) => {
          if (snap.empty) return;
          const subs = snap.docs.map(
            (d) => ({ ...(d.data() as any), id: d.id } as TelegramSubscriptionRecord)
          );
          setTelegramSubscriptions(subs);
          TelegramAndAnnouncementsStorage.saveTelegramSubscriptions(subs);
        },
        () => {}
      );

      if (isAdmin || isSuperAdmin || isModerator) {
        unsubLogs = onSnapshot(
          collection(db, 'notification_logs'),
          (snap) => {
            if (snap.empty) return;
            const logs = snap.docs
              .map(
                (d) => ({ ...(d.data() as any), id: d.id } as NotificationDeliveryLog)
              )
              .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
            setNotificationLogs(logs);
            TelegramAndAnnouncementsStorage.saveNotificationLogs(logs);
          },
          () => {}
        );
      }
    }

    return () => {
      unsubAnn();
      unsubSubs();
      unsubLogs();
    };
  }, [firebaseUser?.uid, isAdmin, isSuperAdmin, isModerator]);

  const saveThreeTierAnnouncement = async (params: {
    id?: string;
    title: string;
    content: string;
    audienceType: AnnouncementAudienceType;
    targetSupervisorChatIds?: string[];
    status: AnnouncementPublishStatus;
    isImportant: boolean;
    imageUrl?: string;
    linkUrl?: string;
    sendTelegramNow?: boolean;
  }) => {
    if (!canManageContent && !isSuperAdmin && !isAdmin && !isModerator) {
      return {
        success: false,
        message: 'غير مصرح لك بنشر أو تعديل الإعلانات.',
      };
    }

    const res = await createOrUpdateAnnouncement({
      ...params,
      publisherName: actorDisplayName,
      publisherUid: firebaseUser?.uid,
      existingAnnouncements: announcements,
      telegramSubscriptions,
    });

    setAnnouncements(res.updatedList);
    setTelegramSubscriptions(TelegramAndAnnouncementsStorage.getTelegramSubscriptions());
    setNotificationLogs(TelegramAndAnnouncementsStorage.getNotificationLogs());
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message:
        params.status === 'draft'
          ? `تم حفظ الإعلان «${res.announcement.title}» كمسودة.`
          : params.status === 'archived'
          ? `تم أرشفة الإعلان «${res.announcement.title}».`
          : `تم نشر الإعلان «${res.announcement.title}» بنجاح!`,
      telegramResult: res.telegramResult,
    };
  };

  const removeThreeTierAnnouncement = async (announcementId: string) => {
    if (!canManageContent && !isSuperAdmin && !isAdmin) {
      return {
        success: false,
        message: 'غير مصرح لك بحذف الإعلانات.',
      };
    }

    const updated = await deleteAnnouncementRecord({
      announcementId,
      actorName: actorDisplayName,
      actorUid: firebaseUser?.uid,
      existingAnnouncements: announcements,
    });

    setAnnouncements(updated);
    setAuditLogs(LocalStorageManager.getAuditLogs());
    return {
      success: true,
      message: 'تم حذف الإعلان بنجاح.',
    };
  };

  const markAnnouncementAsRead = async (announcementId: string) => {
    const uid = firebaseUser?.uid || currentUser?.id;
    if (!uid) return;
    const updated = await markAnnouncementAsReadByUser({
      announcementId,
      userId: uid,
      existingAnnouncements: announcements,
    });
    setAnnouncements(updated);
  };

  const createTelegramLinkCodeForUser = async (params: {
    userId: string;
    userName: string;
    userRole: 'student' | 'supervisor' | 'admin';
    studentId?: string;
    studentNumber?: number;
  }) => {
    const res = await generateTelegramLinkCode({
      ...params,
      existingCodes: telegramLinkCodes,
    });
    setTelegramLinkCodes(res.updatedCodes);
    return res.codeRecord;
  };

  const linkTelegramAccountWithChatId = async (params: {
    chatId: string;
    telegramUsername?: string;
    telegramFirstName?: string;
    userId: string;
    userName: string;
    userRole: 'student' | 'supervisor' | 'admin';
    studentId?: string;
    studentNumber?: number;
    linkCodeUsed?: string;
  }) => {
    if (!params.chatId || !/^-?\d{5,15}$/.test(params.chatId.trim())) {
      return {
        success: false,
        message:
          'معرف المحادثة (Chat ID) غير صالح. يجب أن يتكون من أرقام فقط (مثال: 123456789) كما يظهر لك عند إرسال /start للبوت.',
      };
    }

    const res = await linkTelegramChatToAccount({
      ...params,
      existingSubscriptions: telegramSubscriptions,
      existingCodes: telegramLinkCodes,
      existingStudents: scrubStudents,
      actorName: actorDisplayName,
    });

    setTelegramSubscriptions(res.updatedSubscriptions);
    setTelegramLinkCodes(res.updatedCodes);
    setScrubStudents(res.updatedStudents);
    ScrubStudentStorage.saveStudents(res.updatedStudents);
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message: `تم ربط حساب Telegram (Chat ID: ${params.chatId.trim()}) بنجاح وتفعيل استلام الإشعارات الفورية!`,
    };
  };

  const changeTelegramSubscriptionStatus = async (
    subscriptionId: string,
    newStatus: 'active' | 'unsubscribed' | 'blocked_by_user'
  ) => {
    const res = await updateTelegramSubscriptionStatus({
      subscriptionId,
      newStatus,
      existingSubscriptions: telegramSubscriptions,
      existingStudents: scrubStudents,
      actorName: actorDisplayName,
    });

    setTelegramSubscriptions(res.updatedSubscriptions);
    setScrubStudents(res.updatedStudents);
    ScrubStudentStorage.saveStudents(res.updatedStudents);
    setAuditLogs(LocalStorageManager.getAuditLogs());

    return {
      success: true,
      message:
        newStatus === 'active'
          ? 'تم تفعيل اشتراك إشعارات Telegram بنجاح.'
          : 'تم إيقاف اشتراك إشعارات Telegram.',
    };
  };

  const sendTargetedTelegramNotification = async (params: {
    title: string;
    messageText: string;
    targetAudience:
      | 'all'
      | 'students'
      | 'supervisors'
      | 'specific_supervisors'
      | 'admins'
      | 'individual';
    targetSupervisorChatIds?: string[];
    targetStudentId?: string;
    targetUserId?: string;
    targetChatIdOverride?: string;
    imageUrl?: string;
    linkUrl?: string;
  }) => {
    const syncedSubs = await syncAutoTelegramSubscribersFromServer({
      existingSubscriptions: telegramSubscriptions,
    });
    setTelegramSubscriptions(syncedSubs);

    const res = await dispatchTelegramNotification({
      ...params,
      sentBy: actorDisplayName,
      sentByUid: firebaseUser?.uid,
      subscriptions: syncedSubs,
    });
    setNotificationLogs(TelegramAndAnnouncementsStorage.getNotificationLogs());
    return {
      success: res.success,
      sentCount: res.sentCount,
      failedCount: res.failedCount,
      message: res.message,
    };
  };

  const syncTelegramSubscribersFromBot = async () => {
    const beforeCount = telegramSubscriptions.length;
    const synced = await syncAutoTelegramSubscribersFromServer({
      existingSubscriptions: telegramSubscriptions,
    });
    setTelegramSubscriptions(synced);
    const addedCount = Math.max(0, synced.length - beforeCount);
    return {
      success: true,
      totalCount: synced.length,
      message:
        addedCount > 0
          ? `تمت مزامنة (${addedCount}) مشترك جديد قام بالضغط على Start في البوت تلقائياً! إجمالي المشتركين الآن: (${synced.length}).`
          : `جميع المشتركين محدثون بالكامل (إجمالي المشتركين: ${synced.length}).`,
    };
  };

  const setTelegramSubscriberVerifiedSupervisor = async (
    subscriptionId: string,
    isVerifiedSupervisor: boolean
  ) => {
    if (!isSuperAdmin && !isAdmin) {
      return {
        success: false,
        message: 'اعتماد صلاحية المشرفين متاح لمدير النظام فقط.',
      };
    }
    const updated = await verifyTelegramSubscriberSupervisorRole({
      subscriptionId,
      isVerifiedSupervisor,
      existingSubscriptions: telegramSubscriptions,
      actorName: actorDisplayName,
    });
    setTelegramSubscriptions(updated);
    setAuditLogs(LocalStorageManager.getAuditLogs());
    return {
      success: true,
      message: isVerifiedSupervisor
        ? 'تم اعتماد المشترك كمشرف موثق بنجاح (سيستلم إشعارات المشرفين).'
        : 'تم تحويل فئة المشترك إلى طالب (لن يستلم إشعارات المشرفين الداخلية).',
    };
  };

  const retryFailedTelegramLog = async (logId: string) => {
    const res = await retryFailedTelegramNotification({
      logId,
      existingLogs: notificationLogs,
      actorName: actorDisplayName,
    });
    setNotificationLogs(res.updatedLogs);
    setAuditLogs(LocalStorageManager.getAuditLogs());
    return {
      success: res.success,
      newlySentCount: res.newlySentCount,
      stillFailedCount: res.stillFailedCount,
      message: res.message,
    };
  };

  const inviteTelegramSupervisorByUsername = async (params: {
    telegramUsername: string;
    displayName: string;
    canViewFinancialDetails: boolean;
    canEditPayments: boolean;
  }) => {
    if (!isSuperAdmin && !isAdmin) {
      return {
        success: false,
        message: 'إدارة مشرفي Telegram متاحة لمدير النظام فقط.',
      };
    }
    const syncedSubs = await syncAutoTelegramSubscribersFromServer({
      existingSubscriptions: telegramSubscriptions,
    });
    const res = await createTelegramSupervisorInviteByUsername({
      ...params,
      existingSubscriptions: syncedSubs,
      actorName: actorDisplayName,
    });
    setTelegramSubscriptions(res.updatedSubscriptions);
    setAuditLogs(LocalStorageManager.getAuditLogs());
    return {
      success: res.success,
      inviteLink: res.inviteLink,
      message: res.message,
    };
  };

  const manageTelegramSupervisorAccess = async (params: {
    subscriptionId: string;
    canViewFinancialDetails?: boolean;
    canEditPayments?: boolean;
    status?: 'active' | 'suspended' | 'unsubscribed' | 'pending_start';
    revokeSupervisorRole?: boolean;
  }) => {
    if (!isSuperAdmin && !isAdmin) {
      return {
        success: false,
        message: 'إدارة صلاحيات مشرفي Telegram متاحة لمدير النظام فقط.',
      };
    }
    const res = await updateTelegramSupervisorPermissionsAndStatus({
      subscriptionId: params.subscriptionId,
      updates: {
        canViewFinancialDetails: params.canViewFinancialDetails,
        canEditPayments: params.canEditPayments,
        status: params.status,
        revokeSupervisorRole: params.revokeSupervisorRole,
      },
      existingSubscriptions: telegramSubscriptions,
      actorName: actorDisplayName,
    });
    setTelegramSubscriptions(res.updatedSubscriptions);
    setAuditLogs(LocalStorageManager.getAuditLogs());
    return {
      success: true,
      message: res.message,
    };
  };

  const sendFinancialReportViaTelegram = async (params: {
    periodLabel: string;
    reportMode: 'detailed' | 'summary_only';
    items: FinancialReportStudentItem[];
    targetSupervisorIds?: string[];
  }) => {
    if (!canManageFinances && !isSuperAdmin && !isAdmin) {
      return {
        success: false,
        sentCount: 0,
        failedCount: 0,
        message: 'غير مصرح لك بإرسال تقارير العمليات المالية.',
      };
    }

    const syncedSubs = await syncAutoTelegramSubscribersFromServer({
      existingSubscriptions: telegramSubscriptions,
    });
    setTelegramSubscriptions(syncedSubs);

    const targetSupervisors =
      params.targetSupervisorIds && params.targetSupervisorIds.length > 0
        ? syncedSubs.filter(
            (s) =>
              params.targetSupervisorIds!.includes(s.id) ||
              params.targetSupervisorIds!.includes(s.chatId)
          )
        : syncedSubs;

    const res = await sendFinancialOperationsReportToSupervisors({
      periodLabel: params.periodLabel,
      reportMode: params.reportMode,
      items: params.items,
      targetSupervisors,
      actorName: actorDisplayName,
      actorUid: firebaseUser?.uid,
    });

    setFinancialReportLogs(res.updatedLogs);
    setAuditLogs(LocalStorageManager.getAuditLogs());
    return {
      success: res.success,
      sentCount: res.sentCount,
      failedCount: res.failedCount,
      message: res.message,
    };
  };

  const executeBatchPaymentAdditions = async (rows: BulkPaymentAdditionRow[]) => {
    if (!canManageFinances && !isSuperAdmin && !isAdmin) {
      return {
        success: false,
        addedPaymentsCount: 0,
        totalAddedIQD: 0,
        message: 'غير مصرح لك بإضافة الدفعات المالية الجماعية.',
      };
    }

    const res = await executeBulkPaymentAdditions({
      rows,
      existingStudents: scrubStudents,
      existingPayments: studentPayments,
      actorName: actorDisplayName,
      actorUid: firebaseUser?.uid,
      actorRole: isSuperAdmin ? 'super_admin' : 'moderator',
    });

    if (res.success) {
      setScrubStudents(res.updatedStudents);
      setStudentPayments(res.updatedPayments);
      setAuditLogs(LocalStorageManager.getAuditLogs());
    }

    return {
      success: res.success,
      addedPaymentsCount: res.addedPaymentsCount,
      totalAddedIQD: res.totalAddedIQD,
      message: res.message,
    };
  };

  return (
    <AppContext.Provider
      value={{
        currentPage,
        navigateTo,
        currentUser,
        isAdmin,
        isSuperAdmin,
        isModerator,
        canManageFinances,
        canManageContent,
        eventConfig,
        graduates: canManageFinances?graduates:graduates.filter(g=>firebaseUser && g.id===firebaseUser.uid),
        payments: canManageFinances?payments:payments.filter(p=>firebaseUser && p.graduateId===firebaseUser.uid),
        announcements,
        media,
        auditLogs: isSuperAdmin?auditLogs:[],
        activeReceipt,
        openReceipt,
        closeReceipt,
        scrubStudents: visibleRoster,
        studentPayments: canManageFinances ? studentPayments : linked && linked.uid===firebaseUser?.uid ? linked.payments : [],
        importOfficial46List,
        reconciliation46Report,
        runReconcile46SubmittedNames,
        siteAnalytics,
        refreshSiteAnalytics,
        importCustomStudentsList,
        addScrubStudent,
        updateScrubStudent,
        archiveSingleScrubStudent,
        restoreSingleScrubStudent,
        deleteEntireStudentListSuperAdmin,
        restoreEntireStudentListSuperAdmin,
        addStudentPayment,
        editStudentPayment,
        verifyStudentPayment,
        voidStudentPayment,
        executeBulkStudentImport,
        updateCompleteStudentProfile,
        linkStudentToAccount,
        unlinkStudentFromAccount,
        resolveStudentReviewFlag,
        confirmStudentReviewDeposit,
        changeStudentPaymentStatusManual,
        isFirebaseConfigured,
        firebaseUser,
        firebaseAuthLoading,
        googleAuthError,
        clearGoogleAuthError,
        signInWithGoogle,
        signInWithGoogleRedirect,
        registerWithEmail,
        loginWithEmail,
        resetPassword,
        signOutFirebase,
        loggedInUsers,
        refreshLoggedInUsers,
        updateMyDisplayName,
        myRegistrationRequest,
        pendingRegistrationRequests,
        submitStudentRegistration,
        approveStudentRegistration,
        rejectStudentRegistration,
        refreshPendingRequests,
        moderatorRequests,
        myModeratorRequest,
        submitModeratorRequest: submitModeratorRequestAction,
        approveModeratorRequest: approveModeratorRequestAction,
        rejectModeratorRequest: rejectModeratorRequestAction,
        promoteUserToModerator: promoteUserToModeratorAction,
        revokeModeratorRole: revokeModeratorRoleAction,
        supervisors,
        refreshSupervisors,
        refreshModeratorRequests,
        login,
        loginWithPhoneOtp,
        logout,
        registerGraduate,
        updateEventConfig,
        addGraduateManually,
        deleteGraduate,
        approveGraduate,
        rejectGraduate,
        suspendGraduate,
        updateGraduateRole,
        recordPayment,
        addAnnouncement,
        updateAnnouncement,
        deleteAnnouncement,
        addMedia,
        deleteMedia,
        approveMedia,
        rejectMedia,
        submitGraduateMedia,
        financialLinkRequests: canManageFinances?financialLinkRequests:financialLinkRequests.filter(r=>firebaseUser && r.userId===firebaseUser.uid),
        submitFinancialLinkRequest,
        approveFinancialLinkRequest,
        rejectFinancialLinkRequest,
        submitStudentPaymentRequest,
        savedDesigns,
        saveStudioDesign,
        deleteStudioDesign,
        updateMyProfileSettings,
        myPermissions,
        updateSupervisorPermissions,
        receiptSubmissions,
        submitSuperQiReceipt,
        approveSuperQiReceipt,
        rejectSuperQiReceipt,
        reanalyzeSuperQiReceipt,
        financialSettlements,
        applyStudentFinancialAdjustment,
        telegramSubscriptions,
        telegramLinkCodes,
        notificationLogs,
        financialReportLogs,
        saveThreeTierAnnouncement,
        removeThreeTierAnnouncement,
        markAnnouncementAsRead,
        createTelegramLinkCodeForUser,
        linkTelegramAccountWithChatId,
        changeTelegramSubscriptionStatus,
        sendTargetedTelegramNotification,
        syncTelegramSubscribersFromBot,
        setTelegramSubscriberVerifiedSupervisor,
        retryFailedTelegramLog,
        inviteTelegramSupervisorByUsername,
        manageTelegramSupervisorAccess,
        sendFinancialReportViaTelegram,
        executeBatchPaymentAdditions,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
