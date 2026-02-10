import os
from pathlib import Path

from dotenv import load_dotenv
load_dotenv(Path(__file__).resolve().parent / ".env")

from flask import Flask
from flask_cors import CORS
from routes import api_bp

app = Flask(__name__)
CORS(app)  # Enable CORS for Next.js frontend

# Base path configuration - set to backend directory
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, 'data')

# Register blueprints
app.register_blueprint(api_bp)

if __name__ == '__main__':
    app.run(debug=True, port=5000)
