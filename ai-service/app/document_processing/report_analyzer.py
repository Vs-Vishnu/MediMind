import base64
import io
import re
from typing import List
from PIL import Image
from pypdf import PdfReader

from app.schemas.contracts import ParsedLabTest, ReportAnalyzeResponse

try:
    import pytesseract
except Exception:  # pragma: no cover
    pytesseract = None


TEST_LINE_REGEX = re.compile(
    r"^([A-Za-z0-9\s\-()/]+?):\s*([0-9]+(?:\.[0-9]+)?)\s*([A-Za-z/%µμ^0-9]*)\s*"
    r"(?:\((?:Ref|Reference|Range)[:\s]*([0-9.<>\-\s]+)\))?",
    re.IGNORECASE,
)


def extract_text_from_bytes(raw_bytes: bytes, mime_type: str) -> str:
    if mime_type == "application/pdf":
        reader = PdfReader(io.BytesIO(raw_bytes))
        pages_text = [page.extract_text() or "" for page in reader.pages]
        return "\n".join(pages_text).strip()

    if mime_type in ("image/jpeg", "image/jpg", "image/png"):
        image = Image.open(io.BytesIO(raw_bytes))
        if pytesseract is not None:
            try:
                return pytesseract.image_to_string(image).strip()
            except Exception:
                return ""
    return ""


def parse_lab_parameters(extracted_text: str) -> List[ParsedLabTest]:
    parsed: List[ParsedLabTest] = []
    for raw_line in extracted_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        match = TEST_LINE_REGEX.match(line)
        if not match:
            continue

        test_name = match.group(1).strip()
        result = match.group(2).strip()
        numeric_val = float(result)
        unit = (match.group(3) or "").strip()
        ref_raw = (match.group(4) or "").strip()

        ref_min = None
        ref_max = None
        status = "unknown"

        if ref_raw:
            range_match = re.search(r"([0-9]+(?:\.[0-9]+)?)\s*-\s*([0-9]+(?:\.[0-9]+)?)", ref_raw)
            lt_match = re.search(r"<\s*([0-9]+(?:\.[0-9]+)?)", ref_raw)
            if range_match:
                ref_min = float(range_match.group(1))
                ref_max = float(range_match.group(2))
                status = "attention" if (numeric_val < ref_min or numeric_val > ref_max) else "normal"
            elif lt_match:
                ref_min = 0.0
                ref_max = float(lt_match.group(1))
                status = "attention" if numeric_val >= ref_max else "normal"

        if status == "normal":
            expl = "Measured result is within the laboratory reference range supplied on this report."
            expl_ta = "பரிசோதனை முடிவு ஆய்வக குறிப்பு வரம்பிற்குள் உள்ளது."
        elif status == "attention":
            expl = (
                "Measured result is outside the supplied laboratory reference range. "
                "Please review this finding with a qualified doctor."
            )
            expl_ta = (
                "பரிசோதனை முடிவு ஆய்வக குறிப்பு வரம்பிற்கு வெளியே உள்ளது. "
                "தகுதிவாய்ந்த மருத்துவரிடம் ஆலோசிக்கவும்."
            )
        else:
            expl = (
                "Reference range was not supplied in the extracted report text; "
                "MediMind AI never invents missing reference ranges."
            )
            expl_ta = "இந்த அறிக்கையில் குறிப்பு வரம்பு வழங்கப்படவில்லை."

        parsed.append(
            ParsedLabTest(
                testName=test_name,
                result=result,
                numericValue=numeric_val,
                unit=unit,
                referenceRange=ref_raw or "Not supplied in report",
                referenceMin=ref_min,
                referenceMax=ref_max,
                status=status,
                explanation=expl,
                explanationTa=expl_ta,
            )
        )

    return parsed


def analyze_report_document(
    file_base64: str, mime_type: str, category: str, language: str = "en"
) -> ReportAnalyzeResponse:
    raw_bytes = base64.b64decode(file_base64)
    extracted_text = extract_text_from_bytes(raw_bytes, mime_type)
    parsed_tests = parse_lab_parameters(extracted_text)

    attention_count = sum(1 for t in parsed_tests if t.status == "attention")
    if parsed_tests:
        summary_en = (
            f"Extracted {len(parsed_tests)} laboratory parameter(s) from this {category} document "
            f"({attention_count} outside supplied reference intervals). Abnormal or borderline findings "
            "require interpretation by a qualified healthcare professional."
        )
        summary_ta = (
            f"இந்த {category} அறிக்கையிலிருந்து {len(parsed_tests)} அளவுகள் பிரித்தெடுக்கப்பட்டன "
            f"({attention_count} வரம்பிற்கு வெளியே). தகுதிவாய்ந்த மருத்துவரிடம் ஆலோசிக்கவும்."
        )
    else:
        summary_en = (
            "Document text was scanned, but no structured numeric test lines with clear values were "
            "detected automatically. Missing values or reference ranges are never inferred."
        )
        summary_ta = "கட்டமைக்கப்பட்ட பரிசோதனை அளவுகள் தானாகக் கண்டறியப்படவில்லை."

    return ReportAnalyzeResponse(
        extractedText=extracted_text,
        parsedTests=parsed_tests,
        aiSummary=summary_en,
        aiSummaryTa=summary_ta,
        isVerifiedMedicalAnalysis=False,
    )

