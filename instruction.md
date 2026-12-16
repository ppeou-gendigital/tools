# 100% Free Local LLM + OpenCode Desktop Setup Guide

Run local AI models completely offline on your own hardware with zero monthly subscriptions.

---

## Step 1: Install the Local LLM Server (Ollama)

Download and install **Ollama** for your operating system from: https://ollama.com

- **macOS:** Download the `.dmg` or run in Terminal:
  ```bash
  brew install --cask ollama
  ```
- **Windows:** Download and run `OllamaSetup.exe`.
- **Linux:** Run in Terminal:
  ```bash
  curl -fsSL https://ollama.com | sh
  ```

---

## Step 2: Download a Free Local Model

Open your Terminal (macOS/Linux) or PowerShell (Windows) and pull a model that fits your computer's RAM/VRAM:

- **For 8 GB RAM:**
  ```bash
  ollama pull gemma3:4b
  ```
- **For 16 GB RAM (Recommended):**
  ```bash
  ollama pull qwen3:8b
  ```
- **For 32 GB+ RAM:**
  ```bash
  ollama pull gemma4:31b
  ```

Verify Ollama is running in the background by visiting `http://127.0.0.1:11434` in your browser (it should display: `Ollama is running`).

---

## Step 3: Install OpenCode Desktop (Standalone IDE)

Download and install the native desktop app for your OS from: https://opencode.ai

- **macOS (Homebrew):**
  ```bash
  brew install --cask opencode-desktop
  ```
- **Windows:** Run the `.exe` installer from the download page.
- **Linux:** Install the `.deb` or `.rpm` package from the download page.

---

## Step 4: Create the OpenCode Config File (`opencode.json`)

Create the config directory and `opencode.json` file so OpenCode Desktop connects automatically to your local Ollama server.

### Option A: One-Command Setup (macOS / Linux Terminal)
```bash
mkdir -p ~/.config/opencode && cat << 'EOF' > ~/.config/opencode/opencode.json
{
  "$schema": "https://opencode.ai",
  "model": "ollama/qwen3:8b",
  "providers": {
    "ollama": {
      "settings": {
        "baseURL": "http://127.0.0"
      }
    }
  }
}
EOF
```

### Option B: One-Command Setup (Windows PowerShell)
```powershell
New-Item -ItemType Directory -Force -Path "$env:USERPROFILE\.config\opencode" | Out-Null
@'
{
  "$schema": "https://opencode.ai",
  "model": "ollama/qwen3:8b",
  "providers": {
    "ollama": {
      "settings": {
        "baseURL": "http://127.0.0"
      }
    }
  }
}
'@ | Set-Content -Path "$env:USERPROFILE\.config\opencode\opencode.json" -Encoding UTF8
```

*(Note: If you downloaded `gemma3:4b` or `gemma4:31b` in Step 2, replace `"ollama/qwen3:8b"` with your exact model name.)*

---

## Step 5: Launch & Run Test Cases

1. Ensure the **Ollama** app/service is running in your system tray or menu bar.
2. Open **OpenCode Desktop**.
3. Click **Open Project** and select any folder on your computer.
4. Confirm your local model (`ollama/qwen3:8b`) is selected in the bottom model picker (`Ctrl + '` or `Cmd + '`).
5. Open multiple tabs to run parallel test cases, inspect file diffs, and test changes offline.

---

## Optional: Increase Context Window for Coding Agents

Ollama defaults to a small context window (2k–4k tokens), which can cause coding agents to forget instructions. To increase it to **16,384 tokens**:

1. Run your model in terminal:
   ```bash
   ollama run qwen3:8b
   ```
2. Type these two commands inside the Ollama prompt:
   ```text
   /set parameter num_ctx 16384
   /save qwen3-16k
   ```
3. Update `"model"` in your `opencode.json` to `"ollama/qwen3-16k"`.

