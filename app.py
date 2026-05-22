"""
OCT + Fundus Retinal Disease Classification - Flask Backend
"""

import os
import io
import numpy as np
from flask import Flask, request, jsonify, render_template
from flask_cors import CORS
from PIL import Image

app = Flask(__name__)
CORS(app)

BASE_DIR = os.path.dirname(__file__)
MODELS_DIR = os.path.join(BASE_DIR, "models")

OCT_MODEL_PATH = os.path.join(MODELS_DIR, "oct_model.h5")
FUNDUS_WEIGHTS_PATH = os.path.join(MODELS_DIR, "fundus_model_best_weights.h5")

TARGET_SIZE = (224, 224)

oct_model = None
fundus_model = None


# =========================
# OCT MODEL
# =========================
def load_oct_model():
    global oct_model
    if oct_model is None:
        from tensorflow.keras.models import load_model
        oct_model = load_model(OCT_MODEL_PATH)
        print("[INFO] OCT model loaded:", OCT_MODEL_PATH)
    return oct_model


# =========================
# FUNDUS MODEL
# =========================
def build_fundus_model():
    from tensorflow.keras.applications import EfficientNetB0
    from tensorflow.keras.models import Sequential
    from tensorflow.keras.layers import (
        GlobalAveragePooling2D,
        BatchNormalization,
        Dense,
        Dropout
    )

    base_model = EfficientNetB0(
        include_top=False,
        weights="imagenet",
        input_shape=(224, 224, 3)
    )

    base_model.trainable = False

    model = Sequential([
        base_model,
        GlobalAveragePooling2D(),
        BatchNormalization(),
        Dense(256, activation="relu"),
        Dropout(0.5),
        Dense(4, activation="softmax")
    ])

    return model


def load_fundus_model():
    global fundus_model
    if fundus_model is None:
        fundus_model = build_fundus_model()
        fundus_model.load_weights(FUNDUS_WEIGHTS_PATH)
        print("[INFO] Fundus weights loaded:", FUNDUS_WEIGHTS_PATH)
    return fundus_model


# =========================
# LABELS
# =========================
OCT_CLASSES = ["CNV", "DME", "DRUSEN", "NORMAL"]

FUNDUS_CLASSES = [
    "cataract",
    "diabetic_retinopathy",
    "glaucoma",
    "normal"
]


# =========================
# EXPLANATIONS
# =========================
OCT_EXPLANATIONS = {
    "CNV": {
        "en": "Choroidal Neovascularization (CNV) — Abnormal blood vessels grow beneath the retina and may affect vision.",
        "ar": "تكوّن أوعية دموية غير طبيعية (CNV) — نمو أوعية دموية أسفل الشبكية وقد يؤثر على الرؤية."
    },
    "DME": {
        "en": "Diabetic Macular Edema (DME) — Fluid accumulation in the macula due to diabetic retinopathy.",
        "ar": "وذمة البقعة السكرية (DME) — تجمع سوائل في منطقة البقعة بسبب اعتلال الشبكية السكري."
    },
    "DRUSEN": {
        "en": "Drusen — Small yellow deposits beneath the retina, often linked with macular degeneration.",
        "ar": "دروزن — ترسبات صفراء صغيرة أسفل الشبكية وترتبط أحيانًا بالتنكس البقعي."
    },
    "NORMAL": {
        "en": "Normal — No clear signs of retinal disease detected in this OCT image.",
        "ar": "طبيعي — لم يتم اكتشاف علامات واضحة لمرض شبكي في صورة OCT."
    }
}

FUNDUS_EXPLANATIONS = {
    "cataract": {
        "en": "Cataract — Clouding of the eye lens that may cause blurry or reduced vision.",
        "ar": "إعتام عدسة العين — عتامة في عدسة العين قد تسبب تشوش أو ضعف في الرؤية."
    },
    "diabetic_retinopathy": {
        "en": "Diabetic Retinopathy — Retinal changes related to diabetes that need medical follow-up.",
        "ar": "اعتلال الشبكية السكري — تغيرات في الشبكية مرتبطة بمرض السكري وتحتاج إلى متابعة طبية."
    },
    "glaucoma": {
        "en": "Glaucoma — A condition that may damage the optic nerve and affect vision.",
        "ar": "الجلوكوما — حالة قد تؤثر على العصب البصري وتسبب ضعفًا في الرؤية."
    },
    "normal": {
        "en": "Normal — No clear signs of disease detected in this fundus image.",
        "ar": "طبيعي — لم يتم اكتشاف علامات واضحة لمرض في صورة قاع العين."
    }
}


# =========================
# PREPROCESSING
# =========================
def read_image(file_bytes):
    img = Image.open(io.BytesIO(file_bytes)).convert("RGB")
    img = img.resize(TARGET_SIZE)
    return img


def preprocess_oct(file_bytes):
    img = read_image(file_bytes)
    arr = np.array(img, dtype=np.float32) / 255.0
    arr = np.expand_dims(arr, axis=0)
    return arr


def preprocess_fundus(file_bytes):
    from tensorflow.keras.applications.efficientnet import preprocess_input

    img = read_image(file_bytes)
    arr = np.array(img, dtype=np.float32)
    arr = preprocess_input(arr)
    arr = np.expand_dims(arr, axis=0)
    return arr


# =========================
# HELPERS
# =========================
def get_uploaded_file():
    if "image" not in request.files:
        return None, jsonify({"error": "No image file provided."}), 400

    file = request.files["image"]

    if file.filename == "":
        return None, jsonify({"error": "No file selected."}), 400

    try:
        file_bytes = file.read()
        return file_bytes, None, None
    except Exception as e:
        return None, jsonify({"error": f"Failed to read uploaded file: {e}"}), 400


# =========================
# ROUTES
# =========================
@app.route("/")
def index():
    return render_template("index.html")


@app.route("/predict", methods=["POST"])
@app.route("/predict/oct", methods=["POST"])
def predict_oct():
    file_bytes, error_response, status = get_uploaded_file()
    if error_response:
        return error_response, status

    try:
        img_array = preprocess_oct(file_bytes)
        model = load_oct_model()
        predictions = model.predict(img_array)

        class_idx = int(np.argmax(predictions[0]))
        confidence = float(np.max(predictions[0])) * 100
        predicted_class = OCT_CLASSES[class_idx]

        return jsonify({
            "model_type": "OCT",
            "predicted_class": predicted_class,
            "confidence": round(confidence, 2),
            "explanation_en": OCT_EXPLANATIONS[predicted_class]["en"],
            "explanation_ar": OCT_EXPLANATIONS[predicted_class]["ar"]
        })

    except Exception as e:
        return jsonify({"error": f"OCT prediction failed: {e}"}), 500


@app.route("/predict/fundus", methods=["POST"])
def predict_fundus():
    file_bytes, error_response, status = get_uploaded_file()
    if error_response:
        return error_response, status

    try:
        img_array = preprocess_fundus(file_bytes)
        model = load_fundus_model()
        predictions = model.predict(img_array)

        class_idx = int(np.argmax(predictions[0]))
        confidence = float(np.max(predictions[0])) * 100
        predicted_class = FUNDUS_CLASSES[class_idx]

        return jsonify({
            "model_type": "Fundus",
            "predicted_class": predicted_class,
            "confidence": round(confidence, 2),
            "explanation_en": FUNDUS_EXPLANATIONS[predicted_class]["en"],
            "explanation_ar": FUNDUS_EXPLANATIONS[predicted_class]["ar"]
        })

    except Exception as e:
        return jsonify({"error": f"Fundus prediction failed: {e}"}), 500


if __name__ == "__main__":
    print("=" * 60)
    print("  OCT + Fundus Classification Server")
    print("  Open http://127.0.0.1:5000")
    print("=" * 60)
    app.run(debug=True, host="0.0.0.0", port=5000)