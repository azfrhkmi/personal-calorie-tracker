export type Language = "en" | "ms";

export interface Dictionary {
  appName: string;
  tagline: string;
  nav: {
    dashboard: string;
    scanner: string;
    diary: string;
    progress: string;
    exercise: string;
    water: string;
    reports: string;
    settings: string;
  };
  common: {
    today: string;
    save: string;
    cancel: string;
    delete: string;
    edit: string;
    add: string;
    loading: string;
    calories: string;
    protein: string;
    carbs: string;
    fat: string;
    grams: string;
    kcal: string;
    estimate: string;
    verified: string;
    approximate: string;
    aiEstimate: string;
    noData: string;
    search: string;
    close: string;
  };
  dashboard: {
    title: string;
    remaining: string;
    overBy: string;
    consumed: string;
    target: string;
    completed: string;
    macros: string;
    dailyMeals: string;
    waterIntake: string;
    exerciseSummary: string;
    currentWeight: string;
    weeklyOverview: string;
    onboardingTitle: string;
    onboardingSubtitle: string;
    startOnboarding: string;
    quickLog: string;
    scanMeal: string;
  };
  meals: {
    BREAKFAST: string;
    LUNCH: string;
    DINNER: string;
    SNACKS: string;
  };
  scanner: {
    title: string;
    subtitle: string;
    takePhoto: string;
    uploadGallery: string;
    analyzeWithAi: string;
    uncertaintyNotice: string;
    quotaReachedNotice: string;
    manualFallbackNotice: string;
    confirmAndSave: string;
    compressing: string;
    analyzing: string;
  };
}

export const DICTIONARIES: Record<Language, Dictionary> = {
  en: {
    appName: "CaloriePulse",
    tagline: "Zero-Cost Personal Nutrition",
    nav: {
      dashboard: "Dashboard",
      scanner: "Food Scanner",
      diary: "Food Diary",
      progress: "Progress",
      exercise: "Exercise",
      water: "Water",
      reports: "Reports",
      settings: "Settings",
    },
    common: {
      today: "Today",
      save: "Save",
      cancel: "Cancel",
      delete: "Delete",
      edit: "Edit",
      add: "Add",
      loading: "Loading...",
      calories: "Calories",
      protein: "Protein",
      carbs: "Carbs",
      fat: "Fat",
      grams: "g",
      kcal: "kcal",
      estimate: "Estimate",
      verified: "Verified Ref",
      approximate: "Approximate",
      aiEstimate: "AI Estimate",
      noData: "No entries logged yet",
      search: "Search",
      close: "Close",
    },
    dashboard: {
      title: "Daily Overview",
      remaining: "Remaining",
      overBy: "Over target",
      consumed: "Consumed",
      target: "Target",
      completed: "of daily goal",
      macros: "Macronutrients",
      dailyMeals: "Daily Meals",
      waterIntake: "Water Intake",
      exerciseSummary: "Exercise",
      currentWeight: "Current Weight",
      weeklyOverview: "7-Day Calorie Trend",
      onboardingTitle: "Set Up Your Nutrition Profile",
      onboardingSubtitle:
        "Calculate your personalized BMR, TDEE, and daily macro targets stored locally in your browser storage.",
      startOnboarding: "Create Profile",
      quickLog: "Log Food",
      scanMeal: "Scan Meal",
    },
    meals: {
      BREAKFAST: "Breakfast",
      LUNCH: "Lunch",
      DINNER: "Dinner",
      SNACKS: "Snacks",
    },
    scanner: {
      title: "AI Food Scanner",
      subtitle:
        "Capture a photo or upload from gallery. Confirm portions before saving to your diary.",
      takePhoto: "Take Photo",
      uploadGallery: "Choose Photo",
      analyzeWithAi: "Analyze Food",
      uncertaintyNotice:
        "AI food recognition provides estimates. Actual calories may differ depending on portion size, ingredients, cooking oil and preparation methods.",
      quotaReachedNotice: "Gemini free quota reached",
      manualFallbackNotice:
        "Manual food entry and your local nutrition database continue working normally.",
      confirmAndSave: "Confirm & Save to Diary",
      compressing: "Compressing image...",
      analyzing: "Analyzing plate...",
    },
  },
  ms: {
    appName: "CaloriePulse",
    tagline: "Penjejak Kalori Tanpa Kos",
    nav: {
      dashboard: "Papan Pemuka",
      scanner: "Pengimbas Makanan",
      diary: "Diari Makanan",
      progress: "Kemajuan",
      exercise: "Senaman",
      water: "Air",
      reports: "Laporan",
      settings: "Tetapan",
    },
    common: {
      today: "Hari Ini",
      save: "Simpan",
      cancel: "Batal",
      delete: "Padam",
      edit: "Sunting",
      add: "Tambah",
      loading: "Memuatkan...",
      calories: "Kalori",
      protein: "Protein",
      carbs: "Karbohidrat",
      fat: "Lemak",
      grams: "g",
      kcal: "kcal",
      estimate: "Anggaran",
      verified: "Rujukan Sah",
      approximate: "Anggaran",
      aiEstimate: "Anggaran AI",
      noData: "Tiada rekod lagi",
      search: "Cari",
      close: "Tutup",
    },
    dashboard: {
      title: "Ringkasan Harian",
      remaining: "Baki",
      overBy: "Melebihi sasaran",
      consumed: "Diambil",
      target: "Sasaran",
      completed: "daripada sasaran harian",
      macros: "Makronutrien",
      dailyMeals: "Hidangan Harian",
      waterIntake: "Pengambilan Air",
      exerciseSummary: "Senaman",
      currentWeight: "Berat Semasa",
      weeklyOverview: "Trend Kalori 7 Hari",
      onboardingTitle: "Lengkapkan Profil Pemakanan Anda",
      onboardingSubtitle:
        "Kira BMR, TDEE dan sasaran makro harian anda yang disimpan secara tempatan dalam storan pelayar anda.",
      startOnboarding: "Cipta Profil",
      quickLog: "Rekod Makanan",
      scanMeal: "Imbas Hidangan",
    },
    meals: {
      BREAKFAST: "Sarapan",
      LUNCH: "Makan Tengahari",
      DINNER: "Makan Malam",
      SNACKS: "Snek",
    },
    scanner: {
      title: "Pengimbas Makanan AI",
      subtitle:
        "Ambil gambar atau muat naik dari galeri. Sahkan saiz hidangan sebelum menyimpan.",
      takePhoto: "Ambil Gambar",
      uploadGallery: "Pilih Gambar",
      analyzeWithAi: "Analisis Makanan",
      uncertaintyNotice:
        "Pengecaman makanan AI hanya memberikan anggaran. Kalori sebenar mungkin berbeza bergantung pada saiz hidangan, bahan, minyak masak dan cara penyediaan.",
      quotaReachedNotice: "Kuota percuma Gemini telah dicapai",
      manualFallbackNotice:
        "Rekod makanan manual dan pangkalan data nutrisi tempatan masih berfungsi seperti biasa.",
      confirmAndSave: "Sahkan & Simpan ke Diari",
      compressing: "Memampatkan gambar...",
      analyzing: "Menganalisis hidangan...",
    },
  },
};

export function getDictionary(lang: string | undefined | null): Dictionary {
  return lang === "ms" ? DICTIONARIES.ms : DICTIONARIES.en;
}
