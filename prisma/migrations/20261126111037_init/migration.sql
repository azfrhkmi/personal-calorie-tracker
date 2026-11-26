-- CreateTable
CREATE TABLE "UserProfile" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "name" TEXT NOT NULL DEFAULT 'Personal Profile',
    "age" INTEGER NOT NULL,
    "sex" TEXT NOT NULL DEFAULT 'unspecified',
    "heightCm" REAL NOT NULL,
    "currentWeightKg" REAL NOT NULL,
    "startingWeightKg" REAL NOT NULL,
    "targetWeightKg" REAL NOT NULL,
    "activityLevel" TEXT NOT NULL DEFAULT 'moderate',
    "objective" TEXT NOT NULL DEFAULT 'maintain',
    "bmr" INTEGER NOT NULL,
    "tdee" INTEGER NOT NULL,
    "calorieTarget" INTEGER NOT NULL,
    "proteinTargetG" INTEGER NOT NULL,
    "carbsTargetG" INTEGER NOT NULL,
    "fatTargetG" INTEGER NOT NULL,
    "macroOverride" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Food" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "localName" TEXT,
    "category" TEXT NOT NULL,
    "servingName" TEXT NOT NULL DEFAULT '1 serving',
    "servingSizeG" REAL NOT NULL DEFAULT 100,
    "caloriesPer100g" REAL NOT NULL,
    "proteinPer100g" REAL NOT NULL,
    "carbsPer100g" REAL NOT NULL,
    "fatPer100g" REAL NOT NULL,
    "fiberPer100g" REAL NOT NULL DEFAULT 0,
    "barcode" TEXT,
    "source" TEXT NOT NULL DEFAULT 'Approximate Reference (Editable)',
    "isVerified" BOOLEAN NOT NULL DEFAULT false,
    "isCustom" BOOLEAN NOT NULL DEFAULT false,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Meal" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "dateStr" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "timeStr" TEXT NOT NULL,
    "notes" TEXT,
    "imagePath" TEXT,
    "aiUsed" BOOLEAN NOT NULL DEFAULT false,
    "aiProvider" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "MealItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "mealId" INTEGER NOT NULL,
    "foodId" INTEGER,
    "foodName" TEXT NOT NULL,
    "portionG" REAL NOT NULL,
    "quantityLabel" TEXT,
    "calories" REAL NOT NULL,
    "proteinG" REAL NOT NULL,
    "carbsG" REAL NOT NULL,
    "fatG" REAL NOT NULL,
    "source" TEXT NOT NULL DEFAULT 'Manual Entry',
    "isAiEstimate" BOOLEAN NOT NULL DEFAULT false,
    "confidence" REAL,
    "cookingMethod" TEXT,
    "ingredientsJson" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "MealItem_mealId_fkey" FOREIGN KEY ("mealId") REFERENCES "Meal" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "MealItem_foodId_fkey" FOREIGN KEY ("foodId") REFERENCES "Food" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "WeightEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "dateStr" TEXT NOT NULL,
    "weightKg" REAL NOT NULL,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "BodyMeasurement" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "dateStr" TEXT NOT NULL,
    "waistCm" REAL,
    "chestCm" REAL,
    "hipsCm" REAL,
    "armsCm" REAL,
    "thighsCm" REAL,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "ExerciseEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "dateStr" TEXT NOT NULL,
    "timeStr" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "durationMin" INTEGER NOT NULL DEFAULT 0,
    "sets" INTEGER,
    "reps" INTEGER,
    "distanceKm" REAL,
    "estimatedCalories" REAL NOT NULL,
    "isEstimate" BOOLEAN NOT NULL DEFAULT true,
    "notes" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "WaterEntry" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "dateStr" TEXT NOT NULL,
    "timeStr" TEXT NOT NULL,
    "amountMl" INTEGER NOT NULL,
    "note" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "SavedMeal" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'LUNCH',
    "itemsJson" TEXT NOT NULL,
    "totalCalories" REAL NOT NULL,
    "totalProteinG" REAL NOT NULL,
    "totalCarbsG" REAL NOT NULL,
    "totalFatG" REAL NOT NULL,
    "useCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "AISettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "activeProvider" TEXT NOT NULL DEFAULT 'GEMINI',
    "geminiModel" TEXT NOT NULL DEFAULT 'gemini-3.8-flash',
    "ollamaEndpoint" TEXT NOT NULL DEFAULT 'http://127.0.0.1:11434',
    "ollamaModel" TEXT NOT NULL DEFAULT 'llava',
    "lastSuccessAt" DATETIME,
    "lastError" TEXT,
    "lastErrorCode" TEXT,
    "quotaExhausted" BOOLEAN NOT NULL DEFAULT false,
    "quotaExhaustedAt" DATETIME,
    "localRequestsToday" INTEGER NOT NULL DEFAULT 0,
    "localRequestsDate" TEXT,
    "localRequestsTotal" INTEGER NOT NULL DEFAULT 0,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "AppSettings" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT DEFAULT 1,
    "language" TEXT NOT NULL DEFAULT 'en',
    "theme" TEXT NOT NULL DEFAULT 'dark',
    "waterTargetMl" INTEGER NOT NULL DEFAULT 2500,
    "weightUnit" TEXT NOT NULL DEFAULT 'kg',
    "subtractExerciseCalories" BOOLEAN NOT NULL DEFAULT false,
    "pinEnabled" BOOLEAN NOT NULL DEFAULT false,
    "pinHash" TEXT,
    "updatedAt" DATETIME NOT NULL
);

-- CreateIndex
CREATE UNIQUE INDEX "Food_barcode_key" ON "Food"("barcode");

-- CreateIndex
CREATE INDEX "Food_name_idx" ON "Food"("name");

-- CreateIndex
CREATE INDEX "Food_category_idx" ON "Food"("category");

-- CreateIndex
CREATE INDEX "Meal_dateStr_idx" ON "Meal"("dateStr");

-- CreateIndex
CREATE INDEX "Meal_dateStr_category_idx" ON "Meal"("dateStr", "category");

-- CreateIndex
CREATE INDEX "MealItem_mealId_idx" ON "MealItem"("mealId");

-- CreateIndex
CREATE INDEX "WeightEntry_dateStr_idx" ON "WeightEntry"("dateStr");

-- CreateIndex
CREATE INDEX "BodyMeasurement_dateStr_idx" ON "BodyMeasurement"("dateStr");

-- CreateIndex
CREATE INDEX "ExerciseEntry_dateStr_idx" ON "ExerciseEntry"("dateStr");

-- CreateIndex
CREATE INDEX "WaterEntry_dateStr_idx" ON "WaterEntry"("dateStr");
