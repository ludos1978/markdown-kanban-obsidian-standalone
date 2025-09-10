# Markdown Kanban - Standalone Node.js Version

## Installation

```bash
npm install
```

## Running the Standalone Server

```bash
# Start server on default port 3456
npm start

# Start with a specific markdown file
node server.js path/to/your/kanban.md

# Start on a different port
PORT=8080 node server.js
```

## Usage

1. Start the server
2. Open your browser to http://localhost:3456
3. The Kanban board will load automatically if you specified a file
4. You can drag and drop cards between columns
5. Changes are saved back to the markdown file

## Features Implemented

- Express web server with WebSocket support
- Real-time updates between browser and server
- Markdown parsing and generation
- Drag and drop functionality
- File watching for external changes
- Undo/redo support
- File search

## Architecture

- `server.js` - Express server with WebSocket handling
- `src/standalone/` - Standalone JavaScript modules without VSCode dependencies
  - `standaloneAdapter.js` - Main adapter for WebSocket communication
  - `markdownParserStandalone.js` - Markdown to Kanban board parser
  - `boardOperationsStandalone.js` - Board manipulation operations
  - `vscodeShims.js` - Compatibility layer for VSCode APIs
- `public/` - Web UI files
  - `index.html` - Main HTML file
  - `websocket-client.js` - WebSocket client for browser
  - `webview.css` - Styling

## Current Status

Basic functionality is working. The application can:
- Load markdown files and display as Kanban board
- Save changes back to markdown
- Handle drag and drop operations
- Provide basic file operations

## Next Steps for Full Conversion

1. Complete HTML/JS functionality to match VSCode extension features
2. Add more robust error handling
3. Implement all keyboard shortcuts
4. Add file backup functionality
5. Implement configuration persistence
6. Add authentication/multi-user support (optional)
7. Create build process for production deployment