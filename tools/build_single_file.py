from pathlib import Path


ROOT = Path(__file__).resolve().parent.parent

html = (ROOT / "index.html").read_text(encoding="utf-8")
css = (ROOT / "styles.css").read_text(encoding="utf-8")
questions = (ROOT / "questions.js").read_text(encoding="utf-8")
app = (ROOT / "app.js").read_text(encoding="utf-8")

html = html.replace(
    '<link rel="manifest" href="./manifest.webmanifest">\n'
    '  <link rel="icon" href="./icon.svg" type="image/svg+xml">\n'
    '  <link rel="apple-touch-icon" href="./icon-192.png">\n'
    '  <link rel="stylesheet" href="./styles.css?v=2">',
    f"  <style>\n{css}\n  </style>",
)
html = html.replace(
    '<script src="./questions.js?v=2"></script>\n'
    '  <script src="./app.js?v=4"></script>',
    f"<script>\n{questions}\n</script>\n  <script>\n{app}\n</script>",
)

(ROOT / "刑知-离线单文件.html").write_text(html, encoding="utf-8")
