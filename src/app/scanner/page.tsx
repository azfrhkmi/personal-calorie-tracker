"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Barcode,
  Camera,
  CheckCircle2,
  Cpu,
  ImagePlus,
  Plus,
  Sparkles,
  Trash2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useApp } from "@/components/app-context";
import {
  apiFetch,
  compressImageFile,
  getNowTimeStr,
} from "@/lib/client-utils";
import { calculateNutrientsForPortion, round1 } from "@/lib/calculations";
import type { EnrichedScannedFood } from "@/lib/food-matcher";

interface AIStatusInfo {
  activeProvider: "GEMINI" | "OLLAMA" | "MANUAL";
  geminiConfigured: boolean;
  geminiModel: string;
  quotaExhausted: boolean;
  ollamaAvailable: boolean;
  ollamaModel: string;
}

interface BarcodeProduct {
  name: string;
  localName: string | null;
  category: string;
  servingName: string;
  servingSizeG: number;
  caloriesPer100g: number;
  proteinPer100g: number;
  carbsPer100g: number;
  fatPer100g: number;
  fiberPer100g: number;
  barcode: string;
  source: string;
  isVerified: boolean;
  existingFoodId: number | null;
}

export default function FoodScannerPage() {
  const { selectedDate, t } = useApp();
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const galleryInputRef = useRef<HTMLInputElement>(null);

  const [aiStatus, setAiStatus] = useState<AIStatusInfo | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [compressionInfo, setCompressionInfo] = useState<string | null>(null);
  const [compressing, setCompressing] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);

  const [mealCategory, setMealCategory] = useState<
    "BREAKFAST" | "LUNCH" | "DINNER" | "SNACKS"
  >("LUNCH");
  const [scanResultMeta, setScanResultMeta] = useState<{
    provider: string;
    model: string;
    imagePath: string | null;
    notes: string;
    uncertaintyNotice: string;
  } | null>(null);
  const [scannedItems, setScannedItems] = useState<EnrichedScannedFood[]>([]);
  const [scanError, setScanError] = useState<{
    message: string;
    isQuotaError?: boolean;
    ollamaAvailable?: boolean;
  } | null>(null);
  const [savedSuccess, setSavedSuccess] = useState<string | null>(null);

  // Barcode state
  const [barcodeInput, setBarcodeInput] = useState("");
  const [barcodeLoading, setBarcodeLoading] = useState(false);
  const [barcodeMsg, setBarcodeMsg] = useState<string | null>(null);
  const [barcodeProduct, setBarcodeProduct] = useState<BarcodeProduct | null>(
    null
  );
  const [barcodePortionG, setBarcodePortionG] = useState("100");
  const [hasBarcodeDetector, setHasBarcodeDetector] = useState(false);

  useEffect(() => {
    apiFetch<{ status: AIStatusInfo }>("/api/ai/settings")
      .then((res) => {
        setHasBarcodeDetector(
          typeof window !== "undefined" && "BarcodeDetector" in window
        );
        setAiStatus(res.status);
      })
      .catch(() => {
        setHasBarcodeDetector(
          typeof window !== "undefined" && "BarcodeDetector" in window
        );
      });
  }, []);

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setScanError(null);
    setSavedSuccess(null);
    setScannedItems([]);
    setScanResultMeta(null);
    setCompressing(true);

    try {
      const compressed = await compressImageFile(file, 1280, 0.82);
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      setPreviewUrl(compressed.previewUrl);
      setSelectedFile(compressed.file);
      const origKb = Math.round(compressed.originalBytes / 1024);
      const compKb = Math.round(compressed.compressedBytes / 1024);
      setCompressionInfo(
        `${origKb} KB → ${compKb} KB (${compressed.width}×${compressed.height} JPEG)`
      );
    } catch (err) {
      setScanError({
        message:
          err instanceof Error ? err.message : "Could not process image file.",
      });
    } finally {
      setCompressing(false);
    }
  }

  async function analyzeImage(overrideProvider?: "GEMINI" | "OLLAMA") {
    if (!selectedFile) return;
    setAnalyzing(true);
    setScanError(null);
    setSavedSuccess(null);

    try {
      const formData = new FormData();
      formData.append("image", selectedFile);
      if (overrideProvider) {
        formData.append("provider", overrideProvider);
      }

      const res = await fetch("/api/ai/scan", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();

      if (!res.ok) {
        setScanError({
          message: data?.error || "AI recognition failed.",
          isQuotaError: Boolean(data?.isQuotaError),
          ollamaAvailable: Boolean(data?.ollamaAvailable),
        });
        // Refresh AI status banner
        apiFetch<{ status: AIStatusInfo }>("/api/ai/settings")
          .then((r) => setAiStatus(r.status))
          .catch(() => null);
        return;
      }

      setScanResultMeta({
        provider: data.provider,
        model: data.model,
        imagePath: data.imagePath,
        notes: data.notes,
        uncertaintyNotice: data.uncertaintyNotice,
      });
      setScannedItems(data.items || []);
    } catch {
      setScanError({
        message:
          "Network error reaching local server. You can log foods manually in Food Diary.",
      });
    } finally {
      setAnalyzing(false);
    }
  }

  function updateItemPortion(tempId: string, newPortionStr: string) {
    const portionG = Math.max(1, Number(newPortionStr) || 0);
    setScannedItems((prev) =>
      prev.map((item) => {
        if (item.tempId !== tempId) return item;
        const calc = calculateNutrientsForPortion(
          {
            caloriesPer100g: item.caloriesPer100g,
            proteinPer100g: item.proteinPer100g,
            carbsPer100g: item.carbsPer100g,
            fatPer100g: item.fatPer100g,
          },
          portionG
        );
        return {
          ...item,
          portionG,
          quantityLabel: `${portionG}g`,
          calories: calc.calories,
          proteinG: calc.proteinG,
          carbsG: calc.carbsG,
          fatG: calc.fatG,
        };
      })
    );
  }

  function updateItemField(
    tempId: string,
    field: "name" | "calories" | "proteinG" | "carbsG" | "fatG",
    value: string
  ) {
    setScannedItems((prev) =>
      prev.map((item) => {
        if (item.tempId !== tempId) return item;
        if (field === "name") return { ...item, name: value };
        return { ...item, [field]: Math.max(0, Number(value) || 0) };
      })
    );
  }

  function addBlankScanItem() {
    setScannedItems((prev) => [
      ...prev,
      {
        tempId: `manual-${Date.now()}`,
        foodId: null,
        name: "Additional Item",
        matchedFoodName: null,
        portionG: 100,
        quantityLabel: "100g",
        calories: 150,
        proteinG: 5,
        carbsG: 20,
        fatG: 5,
        caloriesPer100g: 150,
        proteinPer100g: 5,
        carbsPer100g: 20,
        fatPer100g: 5,
        source: "Manual Addition",
        isAiEstimate: false,
        isVerified: false,
        confidence: 1,
        possibleIngredients: [],
      },
    ]);
  }

  function removeItem(tempId: string) {
    setScannedItems((prev) => prev.filter((item) => item.tempId !== tempId));
  }

  async function confirmAndSaveMeal() {
    if (scannedItems.length === 0) return;
    setSaving(true);
    setScanError(null);
    try {
      await apiFetch("/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          dateStr: selectedDate,
          category: mealCategory,
          timeStr: getNowTimeStr(),
          imagePath: scanResultMeta?.imagePath ?? null,
          aiUsed: Boolean(scanResultMeta),
          aiProvider:
            scanResultMeta?.provider === "GEMINI" ||
            scanResultMeta?.provider === "OLLAMA"
              ? scanResultMeta.provider
              : "MANUAL",
          notes: scanResultMeta?.notes || null,
          items: scannedItems.map((i) => ({
            foodId: i.foodId,
            foodName: i.name,
            portionG: i.portionG,
            quantityLabel: i.quantityLabel,
            calories: i.calories,
            proteinG: i.proteinG,
            carbsG: i.carbsG,
            fatG: i.fatG,
            source: i.source,
            isAiEstimate: i.isAiEstimate,
            confidence: i.confidence,
            cookingMethod: i.cookingMethod || null,
            ingredients: i.possibleIngredients,
          })),
        }),
      });
      setSavedSuccess(
        `Saved ${scannedItems.length} confirmed item(s) to ${t.meals[mealCategory]} for ${selectedDate}.`
      );
      setScannedItems([]);
      setScanResultMeta(null);
      setSelectedFile(null);
      setPreviewUrl(null);
      setCompressionInfo(null);
      window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
    } catch (err) {
      setScanError({
        message: err instanceof Error ? err.message : "Failed to save meal",
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleBarcodeLookup(codeToSearch?: string) {
    const code = (codeToSearch ?? barcodeInput).trim();
    if (!code) return;
    setBarcodeLoading(true);
    setBarcodeMsg(null);
    setBarcodeProduct(null);
    try {
      const res = await apiFetch<{
        found: boolean;
        sourceType: string;
        message?: string;
        product?: BarcodeProduct;
      }>(`/api/barcode?code=${encodeURIComponent(code)}`);
      if (!res.found || !res.product) {
        setBarcodeMsg(res.message || "Product not found.");
      } else {
        setBarcodeProduct(res.product);
        setBarcodePortionG(String(res.product.servingSizeG || 100));
      }
    } catch (err) {
      setBarcodeMsg(
        err instanceof Error ? err.message : "Barcode lookup failed."
      );
    } finally {
      setBarcodeLoading(false);
    }
  }

  async function handleBarcodeImageDetect(
    e: React.ChangeEvent<HTMLInputElement>
  ) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      const DetectorCtor = (
        window as unknown as {
          BarcodeDetector?: new (opts?: { formats?: string[] }) => {
            detect: (img: ImageBitmap) => Promise<Array<{ rawValue?: string }>>;
          };
        }
      ).BarcodeDetector;
      if (!DetectorCtor) {
        setBarcodeMsg(
          "Automatic barcode image scanning is not supported in this browser; please enter the barcode digits manually."
        );
        return;
      }
      const bitmap = await createImageBitmap(file);
      const detector = new DetectorCtor({
        formats: ["ean_13", "ean_8", "upc_a", "upc_e", "code_128"],
      });
      const codes = await detector.detect(bitmap);
      if (codes.length > 0 && codes[0].rawValue) {
        setBarcodeInput(codes[0].rawValue);
        await handleBarcodeLookup(codes[0].rawValue);
      } else {
        setBarcodeMsg(
          "No barcode detected in photo. Try clearer lighting or enter the digits manually."
        );
      }
    } catch {
      setBarcodeMsg(
        "Could not detect barcode from image. Please type the barcode number manually."
      );
    }
  }

  async function saveBarcodeProductToDbAndLog(alsoLogToDiary: boolean) {
    if (!barcodeProduct) return;
    setBarcodeMsg(null);
    try {
      let foodId = barcodeProduct.existingFoodId;
      if (!foodId) {
        const created = await apiFetch<{ food: { id: number } }>("/api/foods", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            name: barcodeProduct.name,
            category: barcodeProduct.category || "Packaged",
            servingName: barcodeProduct.servingName || "100g",
            servingSizeG: barcodeProduct.servingSizeG || 100,
            caloriesPer100g: barcodeProduct.caloriesPer100g,
            proteinPer100g: barcodeProduct.proteinPer100g,
            carbsPer100g: barcodeProduct.carbsPer100g,
            fatPer100g: barcodeProduct.fatPer100g,
            fiberPer100g: barcodeProduct.fiberPer100g || 0,
            barcode: barcodeProduct.barcode,
            source: barcodeProduct.source,
            isVerified: false,
            isCustom: true,
          }),
        });
        foodId = created.food.id;
        setBarcodeProduct((prev) =>
          prev ? { ...prev, existingFoodId: foodId } : prev
        );
      }

      if (alsoLogToDiary) {
        const portion = Math.max(1, Number(barcodePortionG) || 100);
        const calc = calculateNutrientsForPortion(barcodeProduct, portion);
        await apiFetch("/api/meals", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            dateStr: selectedDate,
            category: mealCategory,
            timeStr: getNowTimeStr(),
            aiUsed: false,
            aiProvider: "MANUAL",
            items: [
              {
                foodId,
                foodName: barcodeProduct.name,
                portionG: portion,
                quantityLabel: `${portion}g`,
                calories: calc.calories,
                proteinG: calc.proteinG,
                carbsG: calc.carbsG,
                fatG: calc.fatG,
                source: barcodeProduct.source,
                isAiEstimate: false,
              },
            ],
          }),
        });
        setBarcodeMsg(
          `Saved product to local database and logged ${portion}g to ${t.meals[mealCategory]}.`
        );
        window.dispatchEvent(new CustomEvent("caloriepulse:data-updated"));
      } else {
        setBarcodeMsg("Product saved to your local SQLite food catalog.");
      }
    } catch (err) {
      setBarcodeMsg(
        err instanceof Error ? err.message : "Failed to save product"
      );
    }
  }

  const totalScanCals = Math.round(
    scannedItems.reduce((acc, i) => acc + i.calories, 0)
  );
  const totalScanProtein = round1(
    scannedItems.reduce((acc, i) => acc + i.proteinG, 0)
  );
  const totalScanCarbs = round1(
    scannedItems.reduce((acc, i) => acc + i.carbsG, 0)
  );
  const totalScanFat = round1(
    scannedItems.reduce((acc, i) => acc + i.fatG, 0)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{t.scanner.title}</h1>
          <p className="text-sm text-muted-foreground">{t.scanner.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="outline" className="gap-1.5 py-1 px-2.5">
            <Cpu className="h-3.5 w-3.5 text-primary" />
            <span>
              Provider:{" "}
              {aiStatus?.activeProvider === "GEMINI"
                ? `Gemini Free (${aiStatus.geminiModel})`
                : aiStatus?.activeProvider === "OLLAMA"
                  ? `Ollama (${aiStatus.ollamaModel})`
                  : "Manual Mode"}
            </span>
          </Badge>
        </div>
      </div>

      {/* Zero-Cost & Quota Notices */}
      {aiStatus?.quotaExhausted && (
        <div className="rounded-2xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2">
          <div className="flex items-center gap-2 font-semibold text-amber-300 text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{t.scanner.quotaReachedNotice}</span>
          </div>
          <p className="text-xs text-muted-foreground">
            Requests to Gemini are paused automatically to guarantee zero billing
            charges. {t.scanner.manualFallbackNotice}
          </p>
          <div className="flex flex-wrap gap-2 pt-1">
            <Link href="/diary">
              <Button size="sm" variant="secondary" className="rounded-xl">
                Open Manual Food Diary
              </Button>
            </Link>
            {aiStatus.ollamaAvailable && (
              <Button
                size="sm"
                onClick={() => analyzeImage("OLLAMA")}
                disabled={!selectedFile || analyzing}
                className="rounded-xl"
              >
                Use Local Ollama ({aiStatus.ollamaModel})
              </Button>
            )}
          </div>
        </div>
      )}

      {savedSuccess && (
        <div className="flex items-center gap-2 rounded-2xl border border-primary/40 bg-primary/10 p-4 text-sm text-primary">
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{savedSuccess}</span>
        </div>
      )}

      <Tabs defaultValue="ai-photo" className="space-y-4">
        <TabsList className="rounded-xl">
          <TabsTrigger value="ai-photo" className="gap-1.5 rounded-lg">
            <Camera className="h-4 w-4" />
            <span>Photo Recognition</span>
          </TabsTrigger>
          <TabsTrigger value="barcode" className="gap-1.5 rounded-lg">
            <Barcode className="h-4 w-4" />
            <span>Barcode Lookup</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="ai-photo" className="space-y-5">
          {/* Capture / Upload Card */}
          <Card className="glass-surface rounded-3xl">
            <CardContent className="p-5 sm:p-6 space-y-4">
              {/* Hidden inputs optimized for iPhone Safari camera & gallery */}
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="environment"
                onChange={handleFileSelect}
                className="hidden"
              />
              <input
                ref={galleryInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileSelect}
                className="hidden"
              />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <Button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="h-14 rounded-2xl gap-2.5 text-base font-semibold"
                >
                  <Camera className="h-5 w-5" />
                  <span>{t.scanner.takePhoto}</span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => galleryInputRef.current?.click()}
                  className="h-14 rounded-2xl gap-2.5 text-base font-medium"
                >
                  <ImagePlus className="h-5 w-5" />
                  <span>{t.scanner.uploadGallery}</span>
                </Button>
              </div>

              {compressing && (
                <p className="text-xs text-muted-foreground text-center">
                  {t.scanner.compressing}
                </p>
              )}

              {previewUrl && (
                <div className="space-y-4">
                  <div className="relative overflow-hidden rounded-2xl border border-border bg-black/40 max-h-[340px] flex items-center justify-center">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={previewUrl}
                      alt="Selected meal preview"
                      className="max-h-[340px] w-auto object-contain"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-muted-foreground">
                      Compressed: {compressionInfo}
                    </span>

                    <div className="flex flex-wrap gap-2">
                      {aiStatus?.activeProvider !== "MANUAL" && (
                        <Button
                          type="button"
                          disabled={
                            analyzing ||
                            (aiStatus?.activeProvider === "GEMINI" &&
                              aiStatus?.quotaExhausted)
                          }
                          onClick={() => analyzeImage()}
                          className="gap-2 rounded-xl h-10 px-5 font-semibold"
                        >
                          <Sparkles className="h-4 w-4" />
                          <span>
                            {analyzing
                              ? t.scanner.analyzing
                              : t.scanner.analyzeWithAi}
                          </span>
                        </Button>
                      )}
                      {aiStatus?.ollamaAvailable &&
                        aiStatus?.activeProvider !== "OLLAMA" && (
                          <Button
                            type="button"
                            variant="outline"
                            disabled={analyzing}
                            onClick={() => analyzeImage("OLLAMA")}
                            className="rounded-xl h-10"
                          >
                            Analyze with Ollama
                          </Button>
                        )}
                    </div>
                  </div>
                </div>
              )}

              {scanError && (
                <div className="rounded-2xl border border-destructive/40 bg-destructive/10 p-4 space-y-2 text-sm text-destructive">
                  <div className="font-semibold flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                    <span>{scanError.message}</span>
                  </div>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Link href="/diary">
                      <Button size="sm" variant="secondary" className="rounded-xl">
                        Log Manually in Food Diary
                      </Button>
                    </Link>
                    {scanError.ollamaAvailable && selectedFile && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => analyzeImage("OLLAMA")}
                        className="rounded-xl"
                      >
                        Try Local Ollama Instead
                      </Button>
                    )}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Review & Confirmation Panel */}
          {scannedItems.length > 0 && (
            <Card className="glass-surface rounded-3xl border-primary/30">
              <CardHeader className="pb-3">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <CardTitle className="text-lg font-semibold">
                      Review & Confirm Detected Foods
                    </CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Matched items use your local nutrition database; unmatched
                      items are marked as AI estimates. Nothing is saved until you
                      confirm.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Label htmlFor="scan-meal-cat" className="text-xs">
                      Meal:
                    </Label>
                    <select
                      id="scan-meal-cat"
                      value={mealCategory}
                      onChange={(e) =>
                        setMealCategory(
                          e.target.value as
                            | "BREAKFAST"
                            | "LUNCH"
                            | "DINNER"
                            | "SNACKS"
                        )
                      }
                      className="h-9 rounded-xl border border-input bg-background px-2.5 text-xs font-medium"
                    >
                      <option value="BREAKFAST">{t.meals.BREAKFAST}</option>
                      <option value="LUNCH">{t.meals.LUNCH}</option>
                      <option value="DINNER">{t.meals.DINNER}</option>
                      <option value="SNACKS">{t.meals.SNACKS}</option>
                    </select>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-400" />
                  <span>{t.scanner.uncertaintyNotice}</span>
                </div>

                <div className="space-y-3">
                  {scannedItems.map((item) => (
                    <div
                      key={item.tempId}
                      className="rounded-2xl border border-border bg-background/50 p-4 space-y-3"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="flex-1 min-w-[200px] space-y-1">
                          <Input
                            value={item.name}
                            onChange={(e) =>
                              updateItemField(item.tempId, "name", e.target.value)
                            }
                            aria-label="Food name"
                            className="font-medium h-9"
                          />
                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            <Badge
                              variant={item.isAiEstimate ? "outline" : "secondary"}
                              className="text-[10px]"
                            >
                              {item.isAiEstimate
                                ? "AI Estimate"
                                : `Matched: ${item.matchedFoodName}`}
                            </Badge>
                            <Badge variant="outline" className="text-[10px]">
                              Confidence: {Math.round(item.confidence * 100)}%
                            </Badge>
                            {item.cookingMethod && (
                              <Badge variant="outline" className="text-[10px]">
                                {item.cookingMethod}
                              </Badge>
                            )}
                          </div>
                          {item.possibleIngredients.length > 0 && (
                            <p className="text-[11px] text-muted-foreground">
                              Ingredients: {item.possibleIngredients.join(", ")}
                            </p>
                          )}
                          {item.uncertainty && (
                            <p className="text-[11px] text-amber-400/90">
                              Note: {item.uncertainty}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => removeItem(item.tempId)}
                          aria-label={`Remove ${item.name}`}
                          className="p-2 rounded-xl text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            Portion (g)
                          </Label>
                          <Input
                            type="number"
                            min={1}
                            value={item.portionG}
                            onChange={(e) =>
                              updateItemPortion(item.tempId, e.target.value)
                            }
                            className="h-8 tabular-nums text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            Calories
                          </Label>
                          <Input
                            type="number"
                            min={0}
                            value={item.calories}
                            onChange={(e) =>
                              updateItemField(
                                item.tempId,
                                "calories",
                                e.target.value
                              )
                            }
                            className="h-8 tabular-nums text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            Protein (g)
                          </Label>
                          <Input
                            type="number"
                            step="0.1"
                            min={0}
                            value={item.proteinG}
                            onChange={(e) =>
                              updateItemField(
                                item.tempId,
                                "proteinG",
                                e.target.value
                              )
                            }
                            className="h-8 tabular-nums text-xs"
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-muted-foreground">
                            Carbs (g)
                          </Label>
                          <Input
                            type="number"
                            step="0.1"
                            min={0}
                            value={item.carbsG}
                            onChange={(e) =>
                              updateItemField(
                                item.tempId,
                                "carbsG",
                                e.target.value
                              )
                            }
                            className="h-8 tabular-nums text-xs"
                          />
                        </div>
                        <div className="space-y-1 col-span-2 sm:col-span-1">
                          <Label className="text-[11px] text-muted-foreground">
                            Fat (g)
                          </Label>
                          <Input
                            type="number"
                            step="0.1"
                            min={0}
                            value={item.fatG}
                            onChange={(e) =>
                              updateItemField(item.tempId, "fatG", e.target.value)
                            }
                            className="h-8 tabular-nums text-xs"
                          />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-2 border-t border-border">
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={addBlankScanItem}
                      className="rounded-xl gap-1.5"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Add Missing Item</span>
                    </Button>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      Total: <strong className="text-foreground">{totalScanCals} kcal</strong> · P{" "}
                      {totalScanProtein}g · C {totalScanCarbs}g · F {totalScanFat}g
                    </span>
                  </div>

                  <Button
                    type="button"
                    disabled={saving}
                    onClick={confirmAndSaveMeal}
                    className="h-11 px-5 rounded-xl font-semibold gap-2"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{saving ? "Saving..." : t.scanner.confirmAndSave}</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Optional Barcode Lookup Tab */}
        <TabsContent value="barcode" className="space-y-4">
          <Card className="glass-surface rounded-3xl">
            <CardHeader>
              <CardTitle className="text-base font-semibold">
                Barcode Nutrition Lookup (Optional)
              </CardTitle>
              <p className="text-xs text-muted-foreground">
                Checks your local SQLite database first, then queries Open Food
                Facts public data when online.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col sm:flex-row gap-2">
                <Input
                  placeholder="Enter barcode (e.g. 9556001123456 or 3017624010701)"
                  value={barcodeInput}
                  onChange={(e) => setBarcodeInput(e.target.value)}
                  className="h-11"
                />
                <Button
                  type="button"
                  disabled={barcodeLoading || !barcodeInput.trim()}
                  onClick={() => handleBarcodeLookup()}
                  className="h-11 px-5 rounded-xl"
                >
                  {barcodeLoading ? "Searching..." : "Lookup"}
                </Button>
                {hasBarcodeDetector && (
                  <label className="inline-flex h-11 cursor-pointer items-center justify-center rounded-xl border border-border bg-card px-4 text-sm font-medium hover:bg-muted">
                    <Camera className="h-4 w-4 mr-2" />
                    <span>Scan Photo</span>
                    <input
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={handleBarcodeImageDetect}
                      className="hidden"
                    />
                  </label>
                )}
              </div>

              {barcodeMsg && (
                <div className="rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-xs">
                  {barcodeMsg}
                </div>
              )}

              {barcodeProduct && (
                <div className="rounded-2xl border border-border bg-background/60 p-4 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Badge variant="outline">{barcodeProduct.source}</Badge>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      Barcode: {barcodeProduct.barcode}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                    <div className="sm:col-span-2 lg:col-span-1 space-y-1">
                      <Label className="text-xs">Product Name</Label>
                      <Input
                        value={barcodeProduct.name}
                        onChange={(e) =>
                          setBarcodeProduct({
                            ...barcodeProduct,
                            name: e.target.value,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">kcal / 100g</Label>
                      <Input
                        type="number"
                        value={barcodeProduct.caloriesPer100g}
                        onChange={(e) =>
                          setBarcodeProduct({
                            ...barcodeProduct,
                            caloriesPer100g: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Protein / 100g</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={barcodeProduct.proteinPer100g}
                        onChange={(e) =>
                          setBarcodeProduct({
                            ...barcodeProduct,
                            proteinPer100g: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Carbs / 100g</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={barcodeProduct.carbsPer100g}
                        onChange={(e) =>
                          setBarcodeProduct({
                            ...barcodeProduct,
                            carbsPer100g: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Fat / 100g</Label>
                      <Input
                        type="number"
                        step="0.1"
                        value={barcodeProduct.fatPer100g}
                        onChange={(e) =>
                          setBarcodeProduct({
                            ...barcodeProduct,
                            fatPer100g: Number(e.target.value) || 0,
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-end justify-between gap-3 pt-2 border-t border-border">
                    <div className="flex items-center gap-3">
                      <div className="space-y-1 w-28">
                        <Label className="text-xs">Portion (g)</Label>
                        <Input
                          type="number"
                          min={1}
                          value={barcodePortionG}
                          onChange={(e) => setBarcodePortionG(e.target.value)}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs">Meal</Label>
                        <select
                          value={mealCategory}
                          onChange={(e) =>
                            setMealCategory(
                              e.target.value as
                                | "BREAKFAST"
                                | "LUNCH"
                                | "DINNER"
                                | "SNACKS"
                            )
                          }
                          className="h-9 rounded-lg border border-input bg-background px-2.5 text-xs"
                        >
                          <option value="BREAKFAST">{t.meals.BREAKFAST}</option>
                          <option value="LUNCH">{t.meals.LUNCH}</option>
                          <option value="DINNER">{t.meals.DINNER}</option>
                          <option value="SNACKS">{t.meals.SNACKS}</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => saveBarcodeProductToDbAndLog(false)}
                        className="rounded-xl"
                      >
                        Save to Local DB
                      </Button>
                      <Button
                        type="button"
                        onClick={() => saveBarcodeProductToDbAndLog(true)}
                        className="rounded-xl"
                      >
                        Save & Log to Diary
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
