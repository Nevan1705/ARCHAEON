import os
import tempfile
import pytest
from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.services.repository_service import is_safe_path, analyze_python_file, analyze_js_ts_file

client = TestClient(app)

def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {
        "status": "healthy",
        "service": "archaeon-backend"
    }

def test_path_safety_check():
    # Setup temporary directory as base
    with tempfile.TemporaryDirectory() as temp_dir:
        base = temp_dir
        
        # Paths inside base
        inside_file = os.path.join(base, "app", "main.py")
        assert is_safe_path(base, inside_file) is True
        
        # Paths outside base
        outside_file = os.path.join(base, "..", "some_other_folder")
        assert is_safe_path(base, outside_file) is False
        
        # Tricky dot dot paths that resolve inside base
        tricky_inside = os.path.join(base, "app", "..", "main.py")
        assert is_safe_path(base, tricky_inside) is True

def test_analyze_python_file():
    with tempfile.NamedTemporaryFile(suffix=".py", delete=False, mode="w", encoding="utf-8") as temp_py:
        temp_py.write("""
import sys
import os
from datetime import datetime

class CodeAnalyst:
    def __init__(self, name):
        self.name = name
        
    def analyze(self):
        print("Analyzing...")
        
async def run_analysis():
    analyst = CodeAnalyst("Arche")
    analyst.analyze()

if __name__ == '__main__':
    import math
    print("Starting...")
""")
        temp_py_path = temp_py.name

    try:
        analysis = analyze_python_file(temp_py_path)
        assert analysis.lines_of_code >= 18
        assert "sys" in analysis.imports
        assert "os" in analysis.imports
        assert "datetime.datetime" in analysis.imports
        assert "math" in analysis.imports
        assert "CodeAnalyst" in analysis.classes
        assert "analyze" in analysis.functions
        assert "run_analysis" in analysis.functions
        assert "__init__" in analysis.functions
        assert analysis.entry_point_score >= 10
    finally:
        os.unlink(temp_py_path)

def test_analyze_js_ts_file():
    with tempfile.NamedTemporaryFile(suffix=".ts", delete=False, mode="w", encoding="utf-8") as temp_ts:
        temp_ts.write("""
import { useState, useEffect } from "react";
import axios from "axios";
const utils = require("./utils");

export class ComponentScanner {
  scan() {
    return true;
  }
}

export function helperFunction() {
  return "done";
}

const arrowFunc = (val) => {
  return val * 2;
};
""")
        temp_ts_path = temp_ts.name

    try:
        analysis = analyze_js_ts_file(temp_ts_path)
        assert "react" in analysis.imports
        assert "axios" in analysis.imports
        assert "./utils" in analysis.imports
        assert "ComponentScanner" in analysis.classes
        assert "helperFunction" in analysis.functions
        assert "arrowFunc" in analysis.functions
        assert "ComponentScanner" in analysis.exports
        assert "helperFunction" in analysis.exports
    finally:
        os.unlink(temp_ts_path)
