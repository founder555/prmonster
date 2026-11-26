# PRmonster file reader (runs in the agents' sandbox). Proven parsers only: Microsoft MarkItDown (pptx, docx, xlsx, epub, html,
# pdf text), striprtf (rtf), pypdfium2 (render scanned PDF pages), Pillow + pillow-heif (HEIC/GIF/BMP/TIFF to JPEG).
# Nothing in a file is ever executed. Office macro parts (vbaProject.bin, ActiveX, OLE objects) are removed before reading.
import base64, io, json, os, sys, zipfile
path, mode = sys.argv[1], sys.argv[2]
out = {"ok": False, "warnings": []}
MACRO = ("vbaproject.bin", "vbadata.xml", "/activex/", "/embeddings/", "vbaprojectsignature")
def strip_macros(p):
    if not zipfile.is_zipfile(p): return p
    with zipfile.ZipFile(p) as z:
        bad = [n for n in z.namelist() if any(m in n.lower() for m in MACRO)]
        if not bad: return p
        base, ext = os.path.splitext(p)
        clean_ext = {".docm": ".docx", ".xlsm": ".xlsx", ".pptm": ".pptx"}.get(ext.lower(), ext)
        q = base + ".clean" + clean_ext
        with zipfile.ZipFile(q, "w", zipfile.ZIP_DEFLATED) as w:
            for n in z.namelist():
                if n in bad: continue
                data = z.read(n)
                if n == "[Content_Types].xml":
                    data = data.replace(b"macroEnabled.main+xml", b"main+xml").replace(b"application/vnd.ms-office.vbaProject", b"application/octet-stream")
                w.writestr(n, data)
        out["warnings"].append("macros_removed:%d" % len(bad))
        return q
def jpeg(img, maxside=1600):
    from PIL import Image
    img = img.convert("RGB"); img.thumbnail((maxside, maxside))
    b = io.BytesIO(); img.save(b, "JPEG", quality=85); return base64.b64encode(b.getvalue()).decode(), img.size
try:
    if mode == "markitdown":
        p = strip_macros(path)
        if p.lower().endswith(".rtf"):
            from striprtf.striprtf import rtf_to_text
            out["text"] = rtf_to_text(open(p, "rb").read().decode("latin-1", "replace")); out["parser"] = "striprtf"
        else:
            from markitdown import MarkItDown
            r = MarkItDown(enable_plugins=False).convert(p)
            out["text"] = r.text_content or ""; out["title"] = getattr(r, "title", None); out["parser"] = "markitdown"
        out["text"] = out["text"][:400000]; out["ok"] = True
    elif mode == "pdf_pages":
        import pypdfium2 as pdfium
        doc = pdfium.PdfDocument(path); n = len(doc); out["pages"] = n; imgs = []
        for i in range(min(n, int(sys.argv[3]) if len(sys.argv) > 3 else 4)):
            b64, size = jpeg(doc[i].render(scale=1.6).to_pil(), 1500); imgs.append(b64)
        out["images"] = imgs; out["parser"] = "pypdfium2"; out["ok"] = True
    elif mode == "image":
        from PIL import Image
        try:
            import pillow_heif; pillow_heif.register_heif_opener()
        except Exception: pass
        im = Image.open(path); out["format"] = im.format; out["size"] = im.size
        b64, size = jpeg(im); out["images"] = [b64]; out["parser"] = "pillow" + ("+pillow-heif" if (im.format or "").upper() in ("HEIF", "HEIC") else ""); out["ok"] = True
    else:
        out["error"] = "unknown mode"
except Exception as e:
    out["error"] = (type(e).__name__ + ": " + str(e))[:300]
print(json.dumps(out))
