import os
import tempfile

# Tests never touch real workspaces, keys or the network.
os.environ.update(DATA_DIR=tempfile.mkdtemp(), GEMINI_API_KEY="", GROQ_API_KEY="", WEBHOOK_TOKEN="test-token")  # noqa: S106
