#!/usr/bin/env python3
"""
build.py — Assembles the multi-file site into a single dist.html for offline use.
Install: pip install jinja2
Run:     python3 build.py
"""
import os, re
from jinja2 import Template

BASE = os.path.dirname(os.path.abspath(__file__))

def read(fname):
    with open(os.path.join(BASE, fname)) as f:
        return f.read()

html = read('index.html')

# Replace <link rel="stylesheet" href="styles.css"> with inline <style>
html = html.replace(
    '<link rel="stylesheet" href="styles.css">',
    '<style>\n' + read('styles.css') + '\n</style>'
)

# Replace each <script src="X.js"></script> with inline <script>
for js_file in ['data-pipeline.js', 'data-opts.js', 'data-target.js', 'data-tutorial.js', 'app.js']:
    html = html.replace(
        f'<script src="{js_file}"></script>',
        '<script>\n' + read(js_file) + '\n</script>'
    )

out_path = os.path.join(BASE, 'dist.html')
with open(out_path, 'w') as f:
    f.write(html)

kb = os.path.getsize(out_path) / 1024
print(f"Built dist.html ({kb:.0f} KB)")
