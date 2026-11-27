import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  ChevronRight,
  Clock,
  Copy,
  CreditCard,
  Edit2,
  Eye,
  Film,
  Globe,
  GripVertical,
  HelpCircle,
  Info,
  Layers,
  Link as LinkIcon,
  Loader2,
  Maximize2,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Settings,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { GradeConfig } from '../../types/platform';
import { savePlatformSettingInDb } from '../../services/db';
import { uploadMediaFile } from '../../services/storage';

export type PaymentMethodKey = 'vodafone' | 'etisalat' | 'instapay' | 'we' | 'orange';

export interface PaymentMethodItemConfig {
  id: PaymentMethodKey;
  name: string;
  subName: string;
  defaultName: string;
  brandColor: string;
  defaultBrandColor: string;
  accountNumber: string;
  defaultAccountNumber: string;
  accountLabel: string;
  accountPlaceholder: string;
  enabled: boolean;
  customLogoUrl?: string;
  typeBadge: string;
}

export interface BenefitItem {
  id: string;
  text: string;
}

interface TeacherPaymentSettingsManagerProps {
  allGrades: GradeConfig[];
  settingsMap: Record<string, string>;
  onSaved: () => Promise<void>;
  showToast: (msg: string) => void;
}

// ==========================================
// Official High-Fidelity Company Brand Logos
// ==========================================

export const VodafoneOfficialLogo: React.FC<{ className?: string; size?: number }> = ({
  className = '',
  size = 40,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <rect width="64" height="64" rx="14" fill="#E60000" />
    <path
      d="M32 14C23.1634 14 16 21.1634 16 30C16 37.127 20.666 43.164 27.125 45.23V40.852C22.955 38.924 20.078 34.793 20.078 30C20.078 23.415 25.415 18.078 32 18.078C38.585 18.078 43.922 23.415 43.922 30C43.922 35.805 39.774 40.64 34.312 41.718L35.531 45.718C42.843 44.281 48 37.742 48 30C48 21.1634 40.8366 14 32 14Z"
      fill="white"
    />
    <circle cx="32" cy="30" r="6" fill="white" />
  </svg>
);

export const EtisalatOfficialLogo: React.FC<{ className?: string; size?: number }> = ({
  className = '',
  size = 40,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <rect width="64" height="64" rx="14" fill="#00A34D" />
    <path
      d="M17 38.5C17 28.835 24.835 21 34.5 21C39.535 21 44.088 23.128 47.28 26.54L42.88 30.68C40.82 28.49 37.83 27.1 34.5 27.1C28.2 27.1 23.1 32.2 23.1 38.5C23.1 44.8 28.2 49.9 34.5 49.9C39.21 49.9 43.23 47.05 44.97 43H34.5V37.2H51.2C51.6 39.1 51.9 41.1 51.9 43.2C51.9 52.865 44.065 60.7 34.4 60.7C24.735 60.7 17 48.165 17 38.5Z"
      fill="white"
      fillOpacity="0.15"
    />
    <text
      x="32"
      y="38"
      textAnchor="middle"
      fontSize="20"
      fontWeight="900"
      fontFamily="sans-serif"
      fill="#FFFFFF"
      letterSpacing="-0.5"
    >
      e&amp;
    </text>
    <text
      x="32"
      y="49"
      textAnchor="middle"
      fontSize="8.5"
      fontWeight="700"
      fontFamily="sans-serif"
      fill="#E6F9EE"
    >
      اتصالات
    </text>
  </svg>
);

export const OrangeOfficialLogo: React.FC<{ className?: string; size?: number }> = ({
  className = '',
  size = 40,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <rect width="64" height="64" rx="14" fill="#FF7900" />
    <rect x="14" y="14" width="36" height="36" rx="6" fill="#000000" />
    <path
      d="M32 20C25.3726 20 20 25.3726 20 32C20 38.6274 25.3726 44 32 44C38.6274 44 44 38.6274 44 32C44 25.3726 38.6274 20 32 20ZM32 39.5C27.8579 39.5 24.5 36.1421 24.5 32C24.5 27.8579 27.8579 24.5 32 24.5C36.1421 24.5 39.5 27.8579 39.5 32C39.5 36.1421 36.1421 39.5 32 39.5Z"
      fill="#FF7900"
    />
    <text
      x="32"
      y="58"
      textAnchor="middle"
      fontSize="7"
      fontWeight="800"
      fontFamily="sans-serif"
      fill="#FFFFFF"
    >
      orange
    </text>
  </svg>
);

export const InstaPayOfficialLogo: React.FC<{ className?: string; size?: number }> = ({
  className = '',
  size = 40,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <rect width="64" height="64" rx="14" fill="#006B70" />
    <rect x="0" y="0" width="64" height="64" rx="14" fill="url(#instapay-grad)" />
    <defs>
      <linearGradient id="instapay-grad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
        <stop stopColor="#006B70" />
        <stop offset="1" stopColor="#5B21B6" />
      </linearGradient>
    </defs>
    <path
      d="M32 15L44 24V40L32 49L20 40V24L32 15Z"
      stroke="#FFFFFF"
      strokeWidth="2.5"
      strokeLinejoin="round"
      fill="none"
    />
    <path
      d="M32 21L39 26.5V37.5L32 43L25 37.5V26.5L32 21Z"
      fill="#FFFFFF"
      fillOpacity="0.25"
    />
    <path
      d="M28 29L32 26L36 29V35L32 38L28 35V29Z"
      fill="#FFFFFF"
    />
    <text
      x="32"
      y="57"
      textAnchor="middle"
      fontSize="7.5"
      fontWeight="900"
      fontFamily="sans-serif"
      fill="#FFFFFF"
      letterSpacing="0.5"
    >
      INSTAPAY
    </text>
  </svg>
);

export const WeOfficialLogo: React.FC<{ className?: string; size?: number }> = ({
  className = '',
  size = 40,
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
  >
    <rect width="64" height="64" rx="14" fill="#5F259F" />
    <circle cx="32" cy="30" r="15" stroke="white" strokeWidth="3" strokeDasharray="60 20" />
    <text
      x="32"
      y="37"
      textAnchor="middle"
      fontSize="17"
      fontWeight="900"
      fontFamily="sans-serif"
      fill="#FFFFFF"
      letterSpacing="-0.5"
    >
      we
    </text>
    <text
      x="32"
      y="53"
      textAnchor="middle"
      fontSize="7"
      fontWeight="700"
      fontFamily="sans-serif"
      fill="#E9D5FF"
    >
      WE Pay
    </text>
  </svg>
);

const DEFAULT_BENEFITS: BenefitItem[] = [
  { id: 'b1', text: 'حصص الشرح الأسبوعية بجودة فائقة وملفات PDF الحصرية للتنزيل.' },
  { id: 'b2', text: 'بنك تدريبات تفاعلي متدرج الصعوبة في النحو والبلاغة والأدب والقراءة.' },
  { id: 'b3', text: 'المساعد الذكي «نبراس AI» للإجابة والشرح على مدار الساعة.' },
  { id: 'b4', text: 'تصحيح فوري وتقارير دورية بمستوى الدرجات ونقاط القوة والضعف.' },
  { id: 'b5', text: 'متابعة أسبوعية مباشرة مع مستر حمادة معتوق وفريق المساعدين.' },
];

const DEFAULT_METHODS: PaymentMethodItemConfig[] = [
  {
    id: 'vodafone',
    name: 'فودافون كاش',
    subName: 'Vodafone Cash · المحفظة الذكية',
    defaultName: 'فودافون كاش',
    brandColor: '#E60000',
    defaultBrandColor: '#E60000',
    accountNumber: '01114711585',
    defaultAccountNumber: '01114711585',
    accountLabel: 'رقم محفظة فودافون كاش للمستقبل',
    accountPlaceholder: 'مثال: 01012345678 أو 01114711585',
    enabled: true,
    typeBadge: 'محفظة إلكترونية',
  },
  {
    id: 'etisalat',
    name: 'اتصالات كاش',
    subName: 'Etisalat Cash · e& مصر',
    defaultName: 'اتصالات كاش',
    brandColor: '#00A34D',
    defaultBrandColor: '#00A34D',
    accountNumber: '01114711585',
    defaultAccountNumber: '01114711585',
    accountLabel: 'رقم محفظة اتصالات كاش',
    accountPlaceholder: 'مثال: 01123456789',
    enabled: true,
    typeBadge: 'محفظة إلكترونية',
  },
  {
    id: 'orange',
    name: 'أورانج كاش',
    subName: 'Orange Cash · أورانج مصر',
    defaultName: 'أورانج كاش',
    brandColor: '#FF7900',
    defaultBrandColor: '#FF7900',
    accountNumber: '01222223344',
    defaultAccountNumber: '01222223344',
    accountLabel: 'رقم محفظة أورانج كاش',
    accountPlaceholder: 'مثال: 01234567890',
    enabled: true,
    typeBadge: 'محفظة إلكترونية',
  },
  {
    id: 'instapay',
    name: 'إنستا باي',
    subName: 'InstaPay · شبكة المدفوعات اللحظية IPN',
    defaultName: 'إنستا باي',
    brandColor: '#006B70',
    defaultBrandColor: '#006B70',
    accountNumber: 'hamada-moatouk@instapay',
    defaultAccountNumber: 'hamada-moatouk@instapay',
    accountLabel: 'عنوان الدفع اللحظي IPA أو رقم الحساب',
    accountPlaceholder: 'مثال: username@instapay أو 010...',
    enabled: true,
    typeBadge: 'شبكة المدفوعات اللحظية IPN',
  },
  {
    id: 'we',
    name: 'WE كاش',
    subName: 'WE Pay · المصرية للاتصالات',
    defaultName: 'WE كاش',
    brandColor: '#5F259F',
    defaultBrandColor: '#5F259F',
    accountNumber: '01555512345',
    defaultAccountNumber: '01555512345',
    accountLabel: 'رقم محفظة WE Pay',
    accountPlaceholder: 'مثال: 01512345678',
    enabled: true,
    typeBadge: 'محفظة إلكترونية',
  },
];

export const TeacherPaymentSettingsManager: React.FC<TeacherPaymentSettingsManagerProps> = ({
  allGrades,
  settingsMap,
  onSaved,
  showToast,
}) => {
  // 1. Target Subscription Scope: 'global' or gradeId (e.g. 'sec-3')
  const [selectedScope, setSelectedScope] = useState<string>('global');

  // Internal Navigation Sub-Sections (مجموعات إعدادات واضحة ومستقلة)
  const [activeSection, setActiveSection] = useState<
    'amount' | 'methods' | 'message_benefits' | 'instructions_video' | 'preview'
  >('amount');

  // Prefix helper for scope-specific settings
  const getScopeKey = (baseKey: string) => {
    return selectedScope === 'global' ? baseKey : `${baseKey}_${selectedScope}`;
  };

  // Section 1: Amount & Activation
  const [amount, setAmount] = useState<string>('200');
  const [payMode, setPayMode] = useState<'always' | 'disabled' | 'scheduled'>('always');
  const [targetAudience, setTargetAudience] = useState<'all' | 'online_only'>('all');
  const [startDate, setStartDate] = useState<string>('');
  const [endDate, setEndDate] = useState<string>('');

  // Section 2: 5 Payment Methods
  const [methods, setMethods] = useState<PaymentMethodItemConfig[]>(DEFAULT_METHODS);
  const [editingMethodId, setEditingMethodId] = useState<PaymentMethodKey | null>(null);

  // Section 3: Message & Benefits
  const [introMessage, setIntroMessage] = useState<string>(
    'أهلًا بك يا بطل في منصة النبراس مع مستر حمادة معتوق. لتفعيل حسابك الرسمي والانضمام إلى مجموعتك الدراسية ومتابعة الحصص والتدريبات التفاعلية، سننتقل معًا في خطوات بسيطة وسريعة لإتمام سداد الاشتراك.'
  );
  const [benefitsMessage, setBenefitsMessage] = useState<string>(
    'من خلال اشتراكك في المنصة، سوف تحصل على الوصول الكامل لجميع الأدوات التعليمية، الامتحانات الدورية، وتصحيح الواجبات والمتابعة المستمرة.'
  );
  const [benefitsList, setBenefitsList] = useState<BenefitItem[]>(DEFAULT_BENEFITS);
  const [newBenefitInput, setNewBenefitInput] = useState<string>('');

  // Section 4: Instructions & Video
  const [transferInstructions, setTransferInstructions] = useState<string>(
    '1. افتح تطبيق محفظتك الإلكترونية أو تطبيق إنستا باي على هاتفك.\n2. اختر «تحويل أموال» وأدخل الرقم أو الحساب الموضح بدقة.\n3. أدخل المبلغ المحدد وتأكد من صحة الاسم والمبلغ.\n4. التقط لقطة شاشة (إيصال التحويل الناجح).\n5. اضغط التالي لرفع صورة الإيصال واستكمال التفعيل الفوري.'
  );
  const [supportPhone, setSupportPhone] = useState<string>('01114711585');
  const [videoUrl, setVideoUrl] = useState<string>('');
  const [videoSourceType, setVideoSourceType] = useState<'none' | 'link' | 'upload'>('none');
  const [isUploadingVideo, setIsUploadingVideo] = useState<boolean>(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState<string>('');
  const [videoPreviewError, setVideoPreviewError] = useState<string>('');

  // Save State
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const videoFileInputRef = useRef<HTMLInputElement | null>(null);
  const logoFileInputRef = useRef<HTMLInputElement | null>(null);

  // Helper to load settings for currently selected scope
  useEffect(() => {
    const rawFee =
      settingsMap[getScopeKey('payment_fee')] ||
      settingsMap['payment_fee'] ||
      settingsMap['subscription_default_fee'] ||
      '200';
    setAmount(rawFee);

    const mode =
      (settingsMap[getScopeKey('payment_mode')] as any) ||
      (settingsMap['payment_mode'] as any) ||
      'always';
    setPayMode(mode);

    const target =
      (settingsMap[getScopeKey('payment_target')] as any) ||
      (settingsMap['payment_target'] as any) ||
      'all';
    setTargetAudience(target);

    setStartDate(settingsMap[getScopeKey('payment_start_date')] || settingsMap['payment_start_date'] || '');
    setEndDate(settingsMap[getScopeKey('payment_end_date')] || settingsMap['payment_end_date'] || '');

    setIntroMessage(
      settingsMap[getScopeKey('payment_intro_message')] ||
        settingsMap['payment_intro_message'] ||
        settingsMap[getScopeKey('payment_custom_message')] ||
        settingsMap['payment_custom_message'] ||
        'أهلًا بك يا بطل في منصة النبراس مع مستر حمادة معتوق. لتفعيل حسابك الرسمي والانضمام إلى مجموعتك الدراسية ومتابعة الحصص والتدريبات التفاعلية، سننتقل معًا في خطوات بسيطة وسريعة لإتمام سداد الاشتراك.'
    );

    setBenefitsMessage(
      settingsMap[getScopeKey('payment_features_message')] ||
        settingsMap['payment_features_message'] ||
        'من خلال اشتراكك في المنصة، سوف تحصل على الوصول الكامل لجميع الأدوات التعليمية، الامتحانات الدورية، وتصحيح الواجبات والمتابعة المستمرة.'
    );

    const rawBenefits =
      settingsMap[getScopeKey('payment_benefits_json')] ||
      settingsMap['payment_benefits_json'];
    if (rawBenefits) {
      try {
        const parsed = JSON.parse(rawBenefits);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setBenefitsList(
            parsed.map((text: string, idx: number) => ({
              id: `b-${idx + 1}-${Date.now()}`,
              text: typeof text === 'string' ? text : String(text),
            }))
          );
        }
      } catch {
        setBenefitsList(DEFAULT_BENEFITS);
      }
    } else {
      setBenefitsList(DEFAULT_BENEFITS);
    }

    setTransferInstructions(
      settingsMap[getScopeKey('payment_transfer_instructions')] ||
        settingsMap['payment_transfer_instructions'] ||
        '1. افتح تطبيق محفظتك الإلكترونية أو تطبيق إنستا باي على هاتفك.\n2. اختر «تحويل أموال» وأدخل الرقم أو الحساب الموضح بدقة.\n3. أدخل المبلغ المحدد وتأكد من صحة الاسم والمبلغ.\n4. التقط لقطة شاشة (إيصال التحويل الناجح).\n5. اضغط التالي لرفع صورة الإيصال واستكمال التفعيل الفوري.'
    );

    setSupportPhone(
      settingsMap[getScopeKey('payment_support_phone')] ||
        settingsMap['payment_support_phone'] ||
        '01114711585'
    );

    const savedVid =
      settingsMap[getScopeKey('payment_video_url')] ||
      settingsMap['payment_video_url'] ||
      '';
    setVideoUrl(savedVid);
    if (savedVid) {
      setVideoSourceType(savedVid.startsWith('blob:') || savedVid.startsWith('data:') || savedVid.includes('workers.dev') ? 'upload' : 'link');
    } else {
      setVideoSourceType('none');
    }

    // Load Methods Config
    const updatedMethods = DEFAULT_METHODS.map((dm) => {
      const enabledVal =
        settingsMap[getScopeKey(`payment_${dm.id}_enabled`)] ??
        settingsMap[`payment_${dm.id}_enabled`];
      const isEnabled = enabledVal !== undefined ? enabledVal !== 'false' : true;

      const customName =
        settingsMap[getScopeKey(`payment_${dm.id}_name`)] ||
        settingsMap[`payment_${dm.id}_name`] ||
        dm.defaultName;

      const customColor =
        settingsMap[getScopeKey(`payment_${dm.id}_color`)] ||
        settingsMap[`payment_${dm.id}_color`] ||
        dm.defaultBrandColor;

      const customAccount =
        settingsMap[getScopeKey(`payment_${dm.id}`)] ||
        settingsMap[`payment_${dm.id}`] ||
        dm.defaultAccountNumber;

      const customLogo =
        settingsMap[getScopeKey(`payment_${dm.id}_logo`)] ||
        settingsMap[`payment_${dm.id}_logo`] ||
        undefined;

      return {
        ...dm,
        name: customName,
        brandColor: customColor,
        accountNumber: customAccount,
        enabled: isEnabled,
        customLogoUrl: customLogo,
      };
    });

    setMethods(updatedMethods);
  }, [selectedScope, settingsMap]);

  // Method update helper
  const handleUpdateMethod = (
    methodId: PaymentMethodKey,
    updates: Partial<PaymentMethodItemConfig>
  ) => {
    setMethods((prev) =>
      prev.map((m) => (m.id === methodId ? { ...m, ...updates } : m))
    );
  };

  // Benefits helpers
  const handleAddBenefit = () => {
    const clean = newBenefitInput.trim();
    if (!clean) return;
    setBenefitsList((prev) => [
      ...prev,
      { id: `b-${Date.now()}-${Math.random()}`, text: clean },
    ]);
    setNewBenefitInput('');
  };

  const handleRemoveBenefit = (id: string) => {
    setBenefitsList((prev) => prev.filter((b) => b.id !== id));
  };

  const handleMoveBenefit = (index: number, direction: 'up' | 'down') => {
    setBenefitsList((prev) => {
      const next = [...prev];
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= next.length) return prev;
      const temp = next[index];
      next[index] = next[targetIndex];
      next[targetIndex] = temp;
      return next;
    });
  };

  const handleEditBenefit = (id: string, text: string) => {
    setBenefitsList((prev) =>
      prev.map((b) => (b.id === id ? { ...b, text } : b))
    );
  };

  // Video Upload Handler with strict validation (type & size)
  const handleVideoFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setVideoPreviewError('');

    // Validation 1: MIME Type
    if (!file.type.startsWith('video/')) {
      showToast('خطأ: يرجى اختيار ملف فيديو صالح (مثل MP4 أو WebM أو MOV)');
      return;
    }

    // Validation 2: Size Limit (Max 50MB)
    const MAX_MB = 50;
    if (file.size > MAX_MB * 1024 * 1024) {
      showToast(`خطأ: حجم الفيديو كبير جدًا (${Math.round(file.size / (1024 * 1024))} ميجابايت). الحد الأقصى المسموح 50 ميجابايت`);
      return;
    }

    setIsUploadingVideo(true);
    setVideoUploadProgress('جاري فحص وتجهيز الفيديو...');

    try {
      setVideoUploadProgress('جاري الرفع إلى مساحة التخزين السحابية...');
      const uploadMeta = await uploadMediaFile(file);
      setVideoUrl(uploadMeta.storage_url);
      setVideoSourceType('upload');
      showToast('تم رفع ملف الفيديو بنجاح!');
    } catch {
      // Graceful fallback to Object URL for preview and local playback
      setVideoUploadProgress('تم حفظ الفيديو محليًا للمعاينة');
      const localUrl = URL.createObjectURL(file);
      setVideoUrl(localUrl);
      setVideoSourceType('upload');
      showToast('تم تحميل الفيديو للمعاينة');
    } finally {
      setIsUploadingVideo(false);
      setVideoUploadProgress('');
      if (videoFileInputRef.current) videoFileInputRef.current.value = '';
    }
  };

  // Custom Logo Upload Handler
  const handleCustomLogoUpload = async (
    methodId: PaymentMethodKey,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      showToast('يرجى اختيار ملف صورة صالح (PNG, JPG, SVG, WebP)');
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      showToast('حجم الصورة كبير، الحد الأقصى 5 ميجابايت');
      return;
    }

    try {
      showToast('جاري رفع الشعار...');
      const res = await uploadMediaFile(file);
      handleUpdateMethod(methodId, { customLogoUrl: res.storage_url });
      showToast('تم تحديث شعار وسيلة الدفع بنجاح!');
    } catch {
      const localUrl = URL.createObjectURL(file);
      handleUpdateMethod(methodId, { customLogoUrl: localUrl });
      showToast('تم حفظ الشعار محليًا');
    } finally {
      if (logoFileInputRef.current) logoFileInputRef.current.value = '';
    }
  };

  // Main Save Handler (Real DB Persistence)
  const handleSaveAll = async () => {
    // Input validation
    const numFee = Number(amount);
    if (isNaN(numFee) || numFee <= 0) {
      showToast('خطأ: يرجى إدخال مبلغ دفع صالح أكبر من الصفر');
      setActiveSection('amount');
      return;
    }

    const enabledCount = methods.filter((m) => m.enabled).length;
    if (enabledCount === 0) {
      showToast('تنبيه: يجب تفعيل وسيلة دفع واحدة على الأقل ليتمكن الطلاب من الدفع!');
    }

    setIsSaving(true);
    try {
      const promises: Promise<void>[] = [];

      // 1. Amount & Activation
      promises.push(savePlatformSettingInDb(getScopeKey('payment_fee'), amount.trim()));
      promises.push(savePlatformSettingInDb(getScopeKey('payment_mode'), payMode));
      promises.push(savePlatformSettingInDb(getScopeKey('payment_target'), targetAudience));
      promises.push(savePlatformSettingInDb(getScopeKey('payment_start_date'), startDate));
      promises.push(savePlatformSettingInDb(getScopeKey('payment_end_date'), endDate));

      // Global fallback if saving global scope
      if (selectedScope === 'global') {
        promises.push(savePlatformSettingInDb('payment_fee', amount.trim()));
        promises.push(savePlatformSettingInDb('subscription_default_fee', amount.trim()));
        promises.push(savePlatformSettingInDb('future_payment_enabled', payMode === 'always' ? 'true' : 'false'));
      }

      // 2. Methods Settings
      methods.forEach((m) => {
        promises.push(
          savePlatformSettingInDb(getScopeKey(`payment_${m.id}_enabled`), m.enabled ? 'true' : 'false')
        );
        promises.push(
          savePlatformSettingInDb(getScopeKey(`payment_${m.id}`), m.accountNumber.trim())
        );
        promises.push(
          savePlatformSettingInDb(getScopeKey(`payment_${m.id}_name`), m.name.trim())
        );
        promises.push(
          savePlatformSettingInDb(getScopeKey(`payment_${m.id}_color`), m.brandColor.trim())
        );
        if (m.customLogoUrl) {
          promises.push(
            savePlatformSettingInDb(getScopeKey(`payment_${m.id}_logo`), m.customLogoUrl)
          );
        }

        // Global fallback for direct keys
        if (selectedScope === 'global') {
          promises.push(savePlatformSettingInDb(`payment_${m.id}_enabled`, m.enabled ? 'true' : 'false'));
          promises.push(savePlatformSettingInDb(`payment_${m.id}`, m.accountNumber.trim()));
          promises.push(savePlatformSettingInDb(`payment_${m.id}_name`, m.name.trim()));
          promises.push(savePlatformSettingInDb(`payment_${m.id}_color`, m.brandColor.trim()));
        }
      });

      // 3. Message & Benefits
      promises.push(
        savePlatformSettingInDb(getScopeKey('payment_intro_message'), introMessage.trim())
      );
      promises.push(
        savePlatformSettingInDb(getScopeKey('payment_custom_message'), introMessage.trim())
      );
      promises.push(
        savePlatformSettingInDb(getScopeKey('payment_features_message'), benefitsMessage.trim())
      );
      const benefitsArray = benefitsList.map((b) => b.text.trim()).filter(Boolean);
      promises.push(
        savePlatformSettingInDb(getScopeKey('payment_benefits_json'), JSON.stringify(benefitsArray))
      );

      if (selectedScope === 'global') {
        promises.push(savePlatformSettingInDb('payment_intro_message', introMessage.trim()));
        promises.push(savePlatformSettingInDb('payment_custom_message', introMessage.trim()));
        promises.push(savePlatformSettingInDb('payment_features_message', benefitsMessage.trim()));
        promises.push(savePlatformSettingInDb('payment_benefits_json', JSON.stringify(benefitsArray)));
      }

      // 4. Instructions & Video
      promises.push(
        savePlatformSettingInDb(getScopeKey('payment_transfer_instructions'), transferInstructions.trim())
      );
      promises.push(
        savePlatformSettingInDb(getScopeKey('payment_support_phone'), supportPhone.trim())
      );
      promises.push(
        savePlatformSettingInDb(
          getScopeKey('payment_video_url'),
          videoSourceType === 'none' ? '' : videoUrl.trim()
        )
      );

      if (selectedScope === 'global') {
        promises.push(savePlatformSettingInDb('payment_transfer_instructions', transferInstructions.trim()));
        promises.push(savePlatformSettingInDb('payment_support_phone', supportPhone.trim()));
        promises.push(
          savePlatformSettingInDb('payment_video_url', videoSourceType === 'none' ? '' : videoUrl.trim())
        );
      }

      await Promise.all(promises);
      await onSaved();
      showToast('تم حفظ كافة إعدادات الدفع بنجاح في قاعدة البيانات!');
    } catch {
      showToast('حدث خطأ أثناء حفظ الإعدادات، يرجى المحاولة ثانية');
    } finally {
      setIsSaving(false);
    }
  };

  // Render Method Logo Component helper
  const renderMethodLogo = (method: PaymentMethodItemConfig, size = 44) => {
    if (method.customLogoUrl) {
      return (
        <img
          src={method.customLogoUrl}
          alt={method.name}
          className="rounded-xl object-cover shadow-xs border border-slate-200 dark:border-slate-700"
          style={{ width: size, height: size }}
        />
      );
    }
    switch (method.id) {
      case 'vodafone':
        return <VodafoneOfficialLogo size={size} />;
      case 'etisalat':
        return <EtisalatOfficialLogo size={size} />;
      case 'orange':
        return <OrangeOfficialLogo size={size} />;
      case 'instapay':
        return <InstaPayOfficialLogo size={size} />;
      case 'we':
        return <WeOfficialLogo size={size} />;
      default:
        return (
          <div
            style={{ backgroundColor: method.brandColor, width: size, height: size }}
            className="rounded-xl flex items-center justify-center text-white font-bold"
          >
            {method.name.slice(0, 2)}
          </div>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Top Scope & Subscription Bar */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/90 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/80 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0 border border-teal-200/60 dark:border-teal-800/60">
            <Settings className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white">
              نظام إعدادات الدفع المرن والشامل
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              تحكم كامل في مبالغ الاشتراك، طرق الدفع الـ 5، الرسائل التوجيهية، المميزات وفيديو الشرح
            </p>
          </div>
        </div>

        {/* Scope Selector: General vs Specific Grade */}
        <div className="flex items-center gap-2">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300 shrink-0">
            تخصيص الاشتراك:
          </label>
          <select
            value={selectedScope}
            onChange={(e) => setSelectedScope(e.target.value)}
            className="h-10 px-3 pr-8 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-teal-800 dark:text-teal-300 focus:outline-none cursor-pointer"
          >
            <option value="global">الاشتراك العام الافتراضي (لكافة الصفوف)</option>
            {allGrades.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title} ({g.monthlyFeeEGP} ج.م افتراضي)
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Settings Navigation Tabs */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 p-1.5 rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700">
        {[
          { id: 'amount', label: '١. مبلغ الاشتراك والتفعيل', icon: Wallet },
          { id: 'methods', label: '٢. إدارة طرق الدفع الـ ٥', icon: CreditCard },
          { id: 'message_benefits', label: '٣. الرسالة والمميزات', icon: Sparkles },
          { id: 'instructions_video', label: '٤. تعليمات التحويل والفيديو', icon: Video },
          { id: 'preview', label: '٥. معاينة واجهة الطالب', icon: Eye },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSection(tab.id as any)}
              className={`h-11 px-3 rounded-xl text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
                isActive
                  ? 'bg-teal-700 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white/50 dark:hover:bg-slate-700/50'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* =========================================================================
          SECTION 1: مبلغ الاشتراك والتفعيل (Amount & Activation)
         ========================================================================= */}
      {activeSection === 'amount' && (
        <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Wallet className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              <span>تحديد مبلغ الدفع وقواعد الاشتراك</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              المبلغ الذي يُطلب من الطالب دفعه فعليًا في واجهة الدفع، ولا يتم الاعتماد على أرقام ثابتة في الكود
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Amount input & Quick suggestions */}
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                المبلغ المطلوب دفعه (جنيه مصري) *
              </label>

              <div className="relative">
                <input
                  type="number"
                  min="1"
                  step="5"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="200"
                  className="w-full h-12 px-4 pr-16 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-lg font-black text-teal-700 dark:text-teal-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
                />
                <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-500">
                  ج.م
                </span>
              </div>

              {/* Quick suggestions */}
              <div>
                <span className="text-[11px] font-semibold text-slate-500 block mb-1.5">
                  اقتراحات سريعة للمبلغ:
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {['50', '100', '150', '200', '250', '300'].map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setAmount(val)}
                      className={`h-8 px-3 rounded-lg text-xs font-bold border transition-colors cursor-pointer ${
                        amount === val
                          ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                          : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-teal-500'
                      }`}
                    >
                      {val} ج.م
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Target Audience */}
            <div className="space-y-3">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                الفئة المستهدفة بإلزامية الدفع
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setTargetAudience('all')}
                  className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer ${
                    targetAudience === 'all'
                      ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 dark:border-teal-500 ring-1 ring-teal-500'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className="font-bold text-xs text-slate-900 dark:text-white block mb-0.5">
                    جميع الطلاب
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    طلاب الحضور في السنتر وطلاب الأونلاين معًا
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setTargetAudience('online_only')}
                  className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer ${
                    targetAudience === 'online_only'
                      ? 'bg-teal-50 dark:bg-teal-950/70 border-teal-600 dark:border-teal-500 ring-1 ring-teal-500'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span className="font-bold text-xs text-slate-900 dark:text-white block mb-0.5">
                    الأونلاين فقط
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    الطلاب الراغبون بتجربة المنصة عن بُعد
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Activation Mode & Scheduling */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              حالة تشغيل واجهة الدفع عند التسجيل
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                { id: 'always', label: 'مفعلة دائمًا', desc: 'يظهر الدفع لجميع المسجلين فورًا' },
                { id: 'scheduled', label: 'مجدولة بوقت', desc: 'تنشط في فترة زمنية محددة فقط' },
                { id: 'disabled', label: 'معطلة مؤقتًا', desc: 'الدخول مجاني بدون طلب دفع حالي' },
              ].map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setPayMode(m.id as any)}
                  className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer ${
                    payMode === m.id
                      ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className="font-bold text-xs block mb-0.5">{m.label}</span>
                  <span className={`text-[11px] block ${payMode === m.id ? 'text-teal-100' : 'text-slate-500'}`}>
                    {m.desc}
                  </span>
                </button>
              ))}
            </div>

            {/* Date Pickers if Scheduled */}
            {payMode === 'scheduled' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-4 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    تاريخ ووقت بدء التفعيل:
                  </label>
                  <input
                    type="datetime-local"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    تاريخ ووقت نهاية التفعيل:
                  </label>
                  <input
                    type="datetime-local"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="w-full h-10 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          SECTION 2: إدارة طرق الدفع الـ ٥ (5 Payment Methods Cards & Customization)
         ========================================================================= */}
      {activeSection === 'methods' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <CreditCard className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                <span>إدارة طرق الدفع الخمس المعتمدة</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                يمكنك تفعيل أو تعطيل أي وسيلة، وتعديل الاسم، ورقم التحويل، واللون، والشعار الرسمي
              </p>
            </div>
            <span className="px-3 py-1 rounded-xl bg-teal-50 dark:bg-teal-950/70 text-teal-700 dark:text-teal-300 text-xs font-bold border border-teal-200/60 dark:border-teal-800/60">
              {methods.filter((m) => m.enabled).length} مفعّلة من ٥
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4">
            {methods.map((method) => {
              const isExpanded = editingMethodId === method.id;

              return (
                <div
                  key={method.id}
                  className={`rounded-2xl border transition-all overflow-hidden ${
                    method.enabled
                      ? 'bg-white dark:bg-slate-900 border-slate-200/90 dark:border-slate-800 shadow-xs'
                      : 'bg-slate-50/70 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800/60 opacity-80'
                  }`}
                >
                  {/* Card Header Bar */}
                  <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5">
                      {/* Logo Icon */}
                      <div className="relative shrink-0">
                        {renderMethodLogo(method, 48)}
                        {!method.enabled && (
                          <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-[1px] rounded-xl flex items-center justify-center">
                            <X className="w-4 h-4 text-white font-bold" />
                          </div>
                        )}
                      </div>

                      <div>
                        <div className="flex items-center gap-2">
                          <h4 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                            {method.name}
                          </h4>
                          <span
                            style={{
                              backgroundColor: `${method.brandColor}18`,
                              color: method.brandColor,
                            }}
                            className="text-[10px] font-bold px-2 py-0.5 rounded-md"
                          >
                            {method.typeBadge}
                          </span>
                        </div>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {method.subName}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      {/* Current Account display */}
                      <div className="hidden sm:block text-right">
                        <span className="text-[10px] text-slate-400 block">رقم التحويل الحالي:</span>
                        <span className="text-xs font-mono font-bold text-teal-700 dark:text-teal-400 dir-ltr block">
                          {method.accountNumber}
                        </span>
                      </div>

                      {/* Enable / Disable Switch Toggle */}
                      <button
                        type="button"
                        onClick={() => handleUpdateMethod(method.id, { enabled: !method.enabled })}
                        className={`h-9 px-3.5 rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer ${
                          method.enabled
                            ? 'bg-emerald-600 text-white shadow-2xs'
                            : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {method.enabled ? (
                          <>
                            <CheckCircle2 className="w-4 h-4" />
                            <span>مفعّلة للطلاب</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="w-4 h-4" />
                            <span>معطّلة (مخفية)</span>
                          </>
                        )}
                      </button>

                      {/* Expand / Collapse Details Button */}
                      <button
                        type="button"
                        onClick={() => setEditingMethodId(isExpanded ? null : method.id)}
                        className="h-9 px-3 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 transition-colors inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                        <span>{isExpanded ? 'إخفاء الإعدادات' : 'تعديل البيانات'}</span>
                      </button>
                    </div>
                  </div>

                  {/* Expanded Customization Form */}
                  {isExpanded && (
                    <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 space-y-4">
                      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                        {/* 1. Name */}
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            اسم الطريقة في واجهة الطالب:
                          </label>
                          <input
                            type="text"
                            value={method.name}
                            onChange={(e) => handleUpdateMethod(method.id, { name: e.target.value })}
                            className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-bold"
                          />
                        </div>

                        {/* 2. Account Number / IPA */}
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            {method.accountLabel}:
                          </label>
                          <input
                            type="text"
                            dir="ltr"
                            value={method.accountNumber}
                            onChange={(e) =>
                              handleUpdateMethod(method.id, { accountNumber: e.target.value })
                            }
                            placeholder={method.accountPlaceholder}
                            className="w-full h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                          />
                        </div>

                        {/* 3. Brand Color */}
                        <div>
                          <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                            لون الهوية البصرية (Hex):
                          </label>
                          <div className="flex items-center gap-2">
                            <input
                              type="color"
                              value={method.brandColor}
                              onChange={(e) =>
                                handleUpdateMethod(method.id, { brandColor: e.target.value })
                              }
                              className="w-10 h-10 rounded-xl cursor-pointer border border-slate-200 dark:border-slate-700 p-0.5 bg-white dark:bg-slate-900"
                            />
                            <input
                              type="text"
                              dir="ltr"
                              value={method.brandColor}
                              onChange={(e) =>
                                handleUpdateMethod(method.id, { brandColor: e.target.value })
                              }
                              className="flex-1 h-10 px-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono font-bold"
                            />
                          </div>
                        </div>
                      </div>

                      {/* Custom Logo Upload & Reset actions */}
                      <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                        <div className="flex items-center gap-2">
                          <label className="h-8 px-3 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-300 inline-flex items-center gap-1.5 cursor-pointer hover:bg-slate-100">
                            <Upload className="w-3.5 h-3.5" />
                            <span>رفع شعار مخصص (اختياري)</span>
                            <input
                              type="file"
                              ref={logoFileInputRef}
                              accept="image/*"
                              onChange={(e) => handleCustomLogoUpload(method.id, e)}
                              className="hidden"
                            />
                          </label>

                          {method.customLogoUrl && (
                            <button
                              type="button"
                              onClick={() => handleUpdateMethod(method.id, { customLogoUrl: undefined })}
                              className="h-8 px-2.5 rounded-lg text-rose-600 dark:text-rose-400 text-xs font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                            >
                              استعادة الشعار الرسمي
                            </button>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            handleUpdateMethod(method.id, {
                              name: method.defaultName,
                              brandColor: method.defaultBrandColor,
                              accountNumber: method.defaultAccountNumber,
                              customLogoUrl: undefined,
                            })
                          }
                          className="text-[11px] text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 underline cursor-pointer"
                        >
                          استعادة الإعدادات الأصلية للشركة
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =========================================================================
          SECTION 3: رسالة ومميزات الاشتراك (Subscription Message & Benefits Editor)
         ========================================================================= */}
      {activeSection === 'message_benefits' && (
        <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-amber-500" />
              <span>محرر رسالة ومميزات الاشتراك</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              اكتب الرسالة التوجيهية وأضف ورتّب نقاط المميزات التي يحصل عليها الطالب بعد الاشتراك
            </p>
          </div>

          {/* 1. Intro Message */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                الرسالة التمهيدية للطالب (في الشاشة الأولى — تأثير الكتابة الحية):
              </label>
              <span className="text-[11px] text-teal-700 dark:text-teal-400 font-semibold">
                تأثير الآلة الكاتبة
              </span>
            </div>

            <textarea
              rows={3}
              value={introMessage}
              onChange={(e) => setIntroMessage(e.target.value)}
              className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white leading-relaxed focus:outline-none resize-none"
            />
          </div>

          {/* 2. Benefits Overview Message */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              رسالة توضيح المميزات (في شاشة المميزات):
            </label>
            <textarea
              rows={2}
              value={benefitsMessage}
              onChange={(e) => setBenefitsMessage(e.target.value)}
              className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white leading-relaxed focus:outline-none resize-none"
            />
          </div>

          {/* 3. Interactive Benefits Points Editor (Add, Edit, Reorder, Delete) */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                  قائمة مميزات الاشتراك ({benefitsList.length} مميزات مضافة)
                </h4>
                <p className="text-xs text-slate-500">
                  يمكنك تعديل أي نقطة، أو تغيير ترتيبها عبر الأسهم، أو حذفها
                </p>
              </div>

              <button
                type="button"
                onClick={() => setBenefitsList(DEFAULT_BENEFITS)}
                className="h-7 px-2.5 rounded-lg text-[11px] font-semibold text-slate-500 hover:text-teal-700 bg-slate-100 dark:bg-slate-800 cursor-pointer"
              >
                استعادة المميزات الافتراضية
              </button>
            </div>

            {/* Add new benefit input */}
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={newBenefitInput}
                onChange={(e) => setNewBenefitInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), handleAddBenefit())}
                placeholder="أضف ميزة جديدة، مثل: بنك أسئلة متجدد يضم أكثر من ٥٠٠٠ تدريب..."
                className="flex-1 h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
              />
              <button
                type="button"
                onClick={handleAddBenefit}
                className="h-11 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>إضافة ميزة</span>
              </button>
            </div>

            {/* List of current benefits */}
            <div className="space-y-2">
              {benefitsList.map((benefit, index) => (
                <div
                  key={benefit.id}
                  className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="flex items-center gap-2.5 flex-1">
                    <span className="w-5 h-5 rounded-full bg-teal-100 dark:bg-teal-900/60 text-teal-700 dark:text-teal-300 font-bold flex items-center justify-center text-[10px] shrink-0">
                      {index + 1}
                    </span>
                    <input
                      type="text"
                      value={benefit.text}
                      onChange={(e) => handleEditBenefit(benefit.id, e.target.value)}
                      className="w-full bg-transparent border-0 text-slate-900 dark:text-white font-medium focus:outline-none"
                    />
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => handleMoveBenefit(index, 'up')}
                      title="تحريك لأعلى"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === benefitsList.length - 1}
                      onClick={() => handleMoveBenefit(index, 'down')}
                      title="تحريك لأسفل"
                      className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemoveBenefit(benefit.id)}
                      title="حذف"
                      className="p-1.5 rounded-lg text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =========================================================================
          SECTION 4: تعليمات الدفع والفيديو (Instructions & Video Tutorial)
         ========================================================================= */}
      {activeSection === 'instructions_video' && (
        <div className="p-5 sm:p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 space-y-6">
          <div className="border-b border-slate-100 dark:border-slate-800 pb-3">
            <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Video className="w-5 h-5 text-teal-600 dark:text-teal-400" />
              <span>تعليمات التحويل والفيديو التوضيحي</span>
            </h3>
            <p className="text-xs text-slate-500 mt-1">
              إعداد الخطوات المكتوبة للتحويل، ورقم الدعم، وخيارات رفع فيديو أو إضافة رابط فيديو
            </p>
          </div>

          {/* 1. Written Instructions */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              خطوات وتعليمات التحويل المكتوبة:
            </label>
            <textarea
              rows={4}
              value={transferInstructions}
              onChange={(e) => setTransferInstructions(e.target.value)}
              className="w-full p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm text-slate-900 dark:text-white leading-relaxed focus:outline-none"
            />
          </div>

          {/* 2. Support Phone Number */}
          <div className="max-w-md space-y-1.5">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              رقم التواصل / واتساب للاستفسارات والدعم الفني:
            </label>
            <input
              type="text"
              dir="ltr"
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
              placeholder="01114711585"
              className="w-full h-11 px-3.5 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-mono font-bold"
            />
          </div>

          {/* 3. Video Options (None / Upload File / External Link) */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-4">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              فيديو شرح خطوات التحويل للطالب:
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                { id: 'none', label: 'بدون فيديو', desc: 'عرض التعليمات المكتوبة فقط بدون فيديو' },
                { id: 'link', label: 'إدخال رابط فيديو', desc: 'يوتيوب، فيميو، أو رابط MP4 مباشر' },
                { id: 'upload', label: 'رفع فيديو من الجهاز', desc: 'رفع ملف فيديو من الكمبيوتر أو الهاتف' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    setVideoSourceType(opt.id as any);
                    if (opt.id === 'none') {
                      setVideoUrl('');
                    }
                  }}
                  className={`p-3.5 rounded-xl border text-right transition-all cursor-pointer ${
                    videoSourceType === opt.id
                      ? 'bg-teal-700 text-white border-teal-700 shadow-2xs'
                      : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span className="font-bold text-xs block mb-0.5">{opt.label}</span>
                  <span className={`text-[11px] block ${videoSourceType === opt.id ? 'text-teal-100' : 'text-slate-500'}`}>
                    {opt.desc}
                  </span>
                </button>
              ))}
            </div>

            {/* Input by Link */}
            {videoSourceType === 'link' && (
              <div className="space-y-2 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                  رابط الفيديو (YouTube أو رابط مباشر):
                </label>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="url"
                      dir="ltr"
                      value={videoUrl}
                      onChange={(e) => setVideoUrl(e.target.value)}
                      placeholder="https://www.youtube.com/watch?v=... أو رابط فيديو مباشر"
                      className="w-full h-11 px-3.5 pr-10 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono"
                    />
                    <LinkIcon className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
                  </div>
                  {videoUrl && (
                    <button
                      type="button"
                      onClick={() => setVideoUrl('')}
                      className="h-11 px-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-600 text-xs font-bold cursor-pointer"
                    >
                      مسح
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Input by Device Upload */}
            {videoSourceType === 'upload' && (
              <div className="space-y-3 p-4 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-bold text-slate-900 dark:text-white block">
                      رفع ملف فيديو من الجهاز
                    </span>
                    <span className="text-[11px] text-slate-500">
                      الصيغ المدعومة: MP4, WebM, MOV · الحد الأقصى للحجم: 50 ميجابايت
                    </span>
                  </div>

                  <label className="h-10 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer shadow-2xs">
                    {isUploadingVideo ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        <span>جاري المعالجة...</span>
                      </>
                    ) : (
                      <>
                        <Upload className="w-4 h-4" />
                        <span>اختر ملف الفيديو</span>
                      </>
                    )}
                    <input
                      type="file"
                      ref={videoFileInputRef}
                      accept="video/mp4,video/webm,video/quicktime"
                      disabled={isUploadingVideo}
                      onChange={handleVideoFileUpload}
                      className="hidden"
                    />
                  </label>
                </div>

                {videoUploadProgress && (
                  <p className="text-xs font-bold text-teal-700 dark:text-teal-400 flex items-center gap-1.5">
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>{videoUploadProgress}</span>
                  </p>
                )}

                {videoUrl && (
                  <div className="text-xs text-slate-600 dark:text-slate-400 flex items-center justify-between pt-1">
                    <span className="truncate max-w-sm">الملف النشط: {videoUrl}</span>
                    <button
                      type="button"
                      onClick={() => setVideoUrl('')}
                      className="text-rose-600 text-[11px] font-bold underline cursor-pointer"
                    >
                      إزالة الفيديو
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* In-Dashboard Interactive Video Preview Player */}
            {videoUrl && videoSourceType !== 'none' && (
              <div className="p-4 rounded-2xl bg-slate-900 text-white space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold flex items-center gap-1.5">
                    <Play className="w-3.5 h-3.5 text-teal-400" />
                    <span>معاينة مشغل الفيديو التوضيحي قبل الحفظ:</span>
                  </span>
                  <span className="text-[10px] text-slate-400">مشغل الطالب التفاعلي</span>
                </div>

                <div className="relative rounded-xl overflow-hidden aspect-video bg-black flex items-center justify-center">
                  {videoUrl.includes('youtube.com') || videoUrl.includes('youtu.be') ? (
                    <iframe
                      src={
                        videoUrl.includes('embed')
                          ? videoUrl
                          : videoUrl.replace('watch?v=', 'embed/')
                      }
                      title="شرح طريقة التحويل"
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  ) : (
                    <video
                      controls
                      playsInline
                      src={videoUrl}
                      className="w-full h-full object-contain"
                    />
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* =========================================================================
          SECTION 5: معاينة واجهة الطالب الكاملة (Live Preview)
         ========================================================================= */}
      {activeSection === 'preview' && (
        <div className="space-y-4">
          <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                <Eye className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                <span>معاينة حية دقيقة لما يراه الطالب في شاشات الدفع</span>
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                تعتمد هذه المعاينة مباشرة على القيم والخيارات المحددة أعلاه قبل حفظها
              </p>
            </div>
            <span className="text-xs font-bold text-teal-700 dark:text-teal-400 bg-teal-50 dark:bg-teal-950/70 px-3 py-1 rounded-xl">
              المبلغ الفعلي: {amount} ج.م
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Screen 1 Preview: Amount & Payment Methods */}
            <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border-2 border-teal-500/30 shadow-md space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                <span className="text-xs font-bold text-slate-500">الخطوة ٢: اختيار طريقة الدفع</span>
                <span className="text-[11px] font-bold text-teal-700 bg-teal-50 dark:bg-teal-950/80 px-2 py-0.5 rounded-md">
                  {methods.filter((m) => m.enabled).length} وسائل متاحة
                </span>
              </div>

              {/* Amount Box */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 flex items-center justify-between">
                <div>
                  <span className="text-xs text-slate-500 block">المبلغ المطلوب دفعه:</span>
                  <div className="flex items-baseline gap-1 mt-0.5">
                    <span className="text-2xl font-black text-teal-700 dark:text-teal-400">
                      {amount}
                    </span>
                    <span className="text-xs font-bold text-slate-600 dark:text-slate-400">
                      جنيه مصري
                    </span>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 text-xs font-bold">
                  {selectedScope === 'global' ? 'اشتراك المنصة' : 'اشتراك مخصص'}
                </span>
              </div>

              {/* Methods List */}
              <div className="space-y-2">
                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 block">
                  طرق الدفع المفعلة التي ستظهر للطالب:
                </span>
                {methods
                  .filter((m) => m.enabled)
                  .map((m) => (
                    <div
                      key={m.id}
                      style={{ borderRightColor: m.brandColor, borderRightWidth: 4 }}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700 flex items-center justify-between"
                    >
                      <div className="flex items-center gap-3">
                        {renderMethodLogo(m, 36)}
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900 dark:text-white">
                              {m.name}
                            </span>
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                              {m.typeBadge}
                            </span>
                          </div>
                          <span className="text-[11px] font-mono text-slate-500 dir-ltr block text-right">
                            {m.accountNumber}
                          </span>
                        </div>
                      </div>
                      <span
                        style={{ color: m.brandColor }}
                        className="text-xs font-bold"
                      >
                        متاح
                      </span>
                    </div>
                  ))}
                {methods.filter((m) => m.enabled).length === 0 && (
                  <p className="text-xs text-rose-500 font-bold p-3 bg-rose-50 dark:bg-rose-950/40 rounded-xl">
                    تحذير: لا توجد أي طريقة دفع مفعّلة حاليًا!
                  </p>
                )}
              </div>
            </div>

            {/* Screen 2 Preview: Benefits & Instructions */}
            <div className="p-5 rounded-3xl bg-white dark:bg-slate-900 border-2 border-teal-500/30 shadow-md space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2">
                <span className="text-xs font-bold text-slate-500">الخطوة ٣ و ٤: المميزات والتعليمات</span>
                <span className="text-[11px] font-bold text-amber-700 bg-amber-50 dark:bg-amber-950/80 px-2 py-0.5 rounded-md">
                  {benefitsList.length} مميزات مرتبة
                </span>
              </div>

              {/* Message */}
              <div className="p-3.5 rounded-xl bg-teal-50/70 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-xs text-slate-800 dark:text-slate-100 leading-relaxed">
                <span className="font-bold text-teal-800 dark:text-teal-300 block mb-1">
                  رسالة المدرس:
                </span>
                <p>{benefitsMessage}</p>
              </div>

              {/* Benefits preview */}
              <div className="space-y-1.5">
                <span className="text-xs font-bold text-slate-800 dark:text-slate-200 block">
                  المميزات التي ستظهر للطالب:
                </span>
                <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {benefitsList.slice(0, 4).map((b, i) => (
                    <div key={b.id} className="flex items-start gap-2">
                      <CheckCircle2 className="w-3.5 h-3.5 text-teal-600 shrink-0 mt-0.5" />
                      <span>{b.text}</span>
                    </div>
                  ))}
                  {benefitsList.length > 4 && (
                    <span className="text-[11px] text-teal-600 font-semibold block">
                      + {benefitsList.length - 4} مميزات إضافية...
                    </span>
                  )}
                </div>
              </div>

              {/* Video Status */}
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                <span className="text-slate-500">حالة الفيديو التوضيحي:</span>
                <span className="font-bold text-slate-800 dark:text-slate-200">
                  {videoSourceType === 'none'
                    ? 'بدون فيديو (تعليمات فقط)'
                    : videoSourceType === 'upload'
                    ? 'فيديو مرفوع من الجهاز'
                    : 'رابط فيديو خارجي'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Main Save Action Bar */}
      <div className="sticky bottom-4 z-20 p-4 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-2 border-teal-600/40 shadow-lg flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="text-right">
          <span className="text-xs font-bold text-slate-900 dark:text-white block">
            حفظ إعدادات الدفع لـ: {selectedScope === 'global' ? 'الاشتراك العام' : allGrades.find((g) => g.id === selectedScope)?.title || selectedScope}
          </span>
          <span className="text-[11px] text-slate-500">
            يتم حفظ المبلغ ({amount} ج.م)، وطرق الدفع ({methods.filter((m) => m.enabled).length} مفعّلة)، والرسائل، والمميزات بشكل دائم في قاعدة البيانات
          </span>
        </div>

        <button
          type="button"
          disabled={isSaving}
          onClick={handleSaveAll}
          className="min-h-[48px] w-full sm:w-auto px-8 rounded-xl bg-teal-700 hover:bg-teal-800 text-white font-bold text-sm shadow-md transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
        >
          {isSaving ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>جاري الحفظ في قاعدة البيانات...</span>
            </>
          ) : (
            <>
              <Save className="w-4 h-4" />
              <span>حفظ الإعدادات في قاعدة البيانات</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
