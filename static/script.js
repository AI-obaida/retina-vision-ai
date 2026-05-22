let selectedFile = null;

const CLASS_FULL_NAMES = {
  CNV: { en: "Choroidal Neovascularization", ar: "تكوّن أوعية دموية غير طبيعية" },
  DME: { en: "Diabetic Macular Edema", ar: "وذمة البقعة السكرية" },
  DRUSEN: { en: "Drusen Deposits", ar: "ترسبات دروزن" },
  NORMAL: { en: "Normal Retina", ar: "شبكية طبيعية" },

  cataract: { en: "Cataract", ar: "إعتام عدسة العين" },
  diabetic_retinopathy: { en: "Diabetic Retinopathy", ar: "اعتلال الشبكية السكري" },
  glaucoma: { en: "Glaucoma", ar: "الجلوكوما" },
  normal: { en: "Normal Fundus", ar: "قاع عين طبيعي" }
};

const imageInput = document.getElementById("imageInput");
const dropZone = document.getElementById("dropZone");
const dropZoneContent = document.getElementById("dropZoneContent");
const previewContainer = document.getElementById("previewContainer");
const previewImage = document.getElementById("previewImage");
const imageInfo = document.getElementById("imageInfo");
const imageFileName = document.getElementById("imageFileName");
const imageFileSize = document.getElementById("imageFileSize");
const errorMessage = document.getElementById("errorMessage");
const errorText = document.getElementById("errorText");
const predictBtn = document.getElementById("predictBtn");

const resultIdle = document.getElementById("resultIdle");
const resultLoading = document.getElementById("resultLoading");
const resultOutput = document.getElementById("resultOutput");

const resultClass = document.getElementById("resultClass");
const resultFullName = document.getElementById("resultFullName");
const confidenceValue = document.getElementById("confidenceValue");
const confidenceBarFill = document.getElementById("confidenceBarFill");
const explanationText = document.getElementById("explanationText");
const recommendationText = document.getElementById("recommendationText");

dropZone.addEventListener("click", () => imageInput.click());

dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  dropZone.classList.add("drag-over");
});

dropZone.addEventListener("dragleave", () => {
  dropZone.classList.remove("drag-over");
});

dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  dropZone.classList.remove("drag-over");
  const file = e.dataTransfer.files[0];
  if (file) handleFileSelection(file);
});

imageInput.addEventListener("change", () => {
  const file = imageInput.files[0];
  if (file) handleFileSelection(file);
});

function getSelectedModelType() {
  const selected = document.querySelector('input[name="modelType"]:checked');
  return selected ? selected.value : "oct";
}

function handleFileSelection(file) {
  if (!file.type.startsWith("image/")) {
    showError("Please select a valid image file (JPG, PNG, BMP, TIFF).");
    return;
  }

  selectedFile = file;
  hideError();
  resetResultPanel();

  const reader = new FileReader();
  reader.onload = (e) => {
    previewImage.src = e.target.result;
    dropZoneContent.style.display = "none";
    previewContainer.style.display = "block";
  };
  reader.readAsDataURL(file);

  imageFileName.textContent = file.name;
  imageFileSize.textContent = formatBytes(file.size);
  imageInfo.style.display = "flex";
}

async function predict() {
  if (!selectedFile) {
    showError("Please select an image before clicking Analyze Image.");
    return;
  }

  hideError();
  setLoading(true);
  animateLoadingSteps();

  const modelType = getSelectedModelType();
  const endpoint = modelType === "fundus" ? "/predict/fundus" : "/predict/oct";

  const formData = new FormData();
  formData.append("image", selectedFile);

  try {
    const response = await fetch(endpoint, {
      method: "POST",
      body: formData,
    });

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || `Server error: ${response.status}`);
    }

    await delay(600);
    setLoading(false);
    showResult(data);

  } catch (err) {
    setLoading(false);
    showError(err.message || "An unexpected error occurred. Please try again.");
  }
}

function showResult(data) {
  const cls = data.predicted_class;
  const conf = Number(data.confidence);

  resultClass.textContent = CLASS_FULL_NAMES[cls]
  ? (currentLang === "ar"
      ? CLASS_FULL_NAMES[cls].ar
      : CLASS_FULL_NAMES[cls].en)
  : cls;

  if (CLASS_FULL_NAMES[cls]) {
    resultFullName.textContent =
      currentLang === "ar" ? CLASS_FULL_NAMES[cls].ar : CLASS_FULL_NAMES[cls].en;
  } else {
    resultFullName.textContent = cls;
  }

  confidenceValue.textContent = conf.toFixed(1) + "%";

  explanationText.textContent =
    currentLang === "ar" ? data.explanation_ar : data.explanation_en;

  recommendationText.textContent =
    currentLang === "ar"
      ? (data.recommendation_ar || "يرجى مراجعة طبيب عيون مختص لتقييم الحالة بشكل دقيق.")
      : (data.recommendation_en || "Please consult a qualified ophthalmologist for accurate medical evaluation.");

  confidenceBarFill.style.width = "0%";
  setTimeout(() => {
    confidenceBarFill.style.width = conf + "%";
  }, 50);

  applyResultTheme(cls);
  resultOutput.style.display = "flex";
}

function applyResultTheme(cls) {
  const themeMap = {
    CNV: { barColor: "#dc2626", textColor: "#991b1b" },
    DME: { barColor: "#d97706", textColor: "#92400e" },
    DRUSEN: { barColor: "#7c3aed", textColor: "#5b21b6" },
    NORMAL: { barColor: "#16a34a", textColor: "#14532d" },

    cataract: { barColor: "#d97706", textColor: "#92400e" },
    diabetic_retinopathy: { barColor: "#dc2626", textColor: "#991b1b" },
    glaucoma: { barColor: "#7c3aed", textColor: "#5b21b6" },
    normal: { barColor: "#16a34a", textColor: "#14532d" }
  };

  const theme = themeMap[cls] || { barColor: "#2563eb", textColor: "#1e40af" };

  confidenceBarFill.style.background =
    `linear-gradient(90deg, ${theme.barColor}99, ${theme.barColor})`;

  resultClass.style.color = theme.textColor;
}

function animateLoadingSteps() {
  const steps = [
    document.getElementById("step1"),
    document.getElementById("step2"),
    document.getElementById("step3"),
  ];

  steps.forEach((s) => { s.className = "loading-step"; });

  steps[0].classList.add("active");

  setTimeout(() => {
    steps[0].classList.remove("active");
    steps[0].classList.add("done");
    steps[1].classList.add("active");
  }, 700);

  setTimeout(() => {
    steps[1].classList.remove("active");
    steps[1].classList.add("done");
    steps[2].classList.add("active");
  }, 1400);

  setTimeout(() => {
    steps[2].classList.remove("active");
    steps[2].classList.add("done");
  }, 2000);
}

function setLoading(isLoading) {
  if (isLoading) {
    resultIdle.style.display = "none";
    resultOutput.style.display = "none";
    resultLoading.style.display = "flex";
    predictBtn.disabled = true;
  } else {
    resultLoading.style.display = "none";
    predictBtn.disabled = false;
  }
}

function showError(message) {
  errorText.textContent = message;
  errorMessage.style.display = "flex";
}

function hideError() {
  errorMessage.style.display = "none";
}

function resetResultPanel() {
  resultIdle.style.display = "flex";
  resultLoading.style.display = "none";
  resultOutput.style.display = "none";
}

function resetForm() {
  selectedFile = null;
  imageInput.value = "";

  previewContainer.style.display = "none";
  dropZoneContent.style.display = "block";
  imageInfo.style.display = "none";

  hideError();
  resetResultPanel();

  confidenceBarFill.style.width = "0%";
  confidenceBarFill.style.background = "";
  resultClass.style.color = "";
}

function formatBytes(bytes) {
  if (bytes < 1024) return bytes + " B";
  if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
  return (bytes / (1024 * 1024)).toFixed(1) + " MB";
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/* Translation */
const langBtn = document.getElementById("langBtn");
let currentLang = "en";

if (langBtn) {
  langBtn.addEventListener("click", function () {
    currentLang = currentLang === "en" ? "ar" : "en";

    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === "ar" ? "rtl" : "ltr";

    document.querySelectorAll("[data-en][data-ar]").forEach(function (el) {
      el.innerHTML = el.getAttribute(`data-${currentLang}`);
    });

    langBtn.textContent = currentLang === "en" ? "AR" : "EN";
  });
}

/* Dark mode */
const themeBtn = document.getElementById("themeBtn");

if (themeBtn) {
  themeBtn.addEventListener("click", function () {
    document.body.classList.toggle("dark-mode");
    themeBtn.textContent = document.body.classList.contains("dark-mode") ? "☀️" : "🌙";
  });
}