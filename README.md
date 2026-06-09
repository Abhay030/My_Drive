# My Drive

**Live Demo**: [https://my-drive-indol-beta.vercel.app/](https://my-drive-indol-beta.vercel.app/)

My Drive is a professional cloud image storage web application designed to look and function similarly to Google Drive. Built on the MERN stack (React, Node.js, Express, MongoDB), it features secure user authentication, multi-level nested folders, automatic cascading folder sizing, dynamic drag-and-drop file uploading, and full Light/Dark mode themes.

---

## Key Features

*   **Secure Authentication**: Signup, Login, and Logout functionality with JWT token validation and password hashing (no external auth providers used).
*   **User-Specific Access**: Multi-tenant data isolation ensures users can only view and manage their own directories and files.
*   **Nested Directories**: Support for folder creation at any depth with breadcrumbs for simple navigation.
*   **Cascading Size Calculation**: Folders automatically aggregate the total size of all images contained within them and all of their sub-folders.
*   **Drag-and-Drop Uploader**: Full-window blur dropzone allows dragging any image file directly into the browser to upload it.
*   **Grid & List View layouts**: Toggle layouts between a visual preview card grid and a detailed tabular file list.
*   **Metadata Details Drawer**: Clicking any item reveals a right-hand sidebar showing previews, creation dates, sizes, types, and action links (Download/Preview).
*   **Light & Dark Themes**: Fluid transitions between a neon glassmorphic dark theme and a high-contrast light slate theme.
*   **Model Context Protocol (MCP) Server**: Exposes backend tools to interact with your drive using AI assistants (e.g., Claude Desktop).

---

## Technical Stack

*   **Frontend**: ReactJS, CSS3 (Vanilla design system with CSS custom variables), Vite, Lucide Icons
*   **Backend**: Node.js, Express, Multer (memory buffer file handler), JWT
*   **Database**: MongoDB (Mongoose schemas with materialized path hierarchy)

---

## Getting Started

### Prerequisites

*   Node.js (v18 or higher)
*   npm (v9 or higher)

### Installation

1.  **Clone the repository**:
    ```bash
    git clone https://github.com/Abhay030/My_Drive.git
    cd My_Drive
    ```

2.  **Configure Environment Variables**:
    Create a `.env` file inside the `backend` folder:
    ```env
    PORT=5000
    MONGODB_URI=mongodb+srv://<username>:<password>@cluster.mongodb.net/dobby-drive
    JWT_SECRET=your_jwt_secret_key
    ```

3.  **Install Dependencies**:
    *   **Backend**:
        ```bash
        cd backend
        npm install
        ```
    *   **Frontend**:
        ```bash
        cd ../frontend
        npm install --legacy-peer-deps
        ```

---

## Running the Application

### 1. Run the Backend Server
Navigate to the `backend` folder and start the API server:
```bash
cd backend
npm start
```
*Note: The server will start on port 5000. If no MongoDB connection is configured, it will log a warning and fallback to a fully functional in-memory database simulation for local testing.*

### 2. Run the React Client
Navigate to the `frontend` folder and start the Vite development server:
```bash
cd frontend
npm run dev
```
Open your browser and navigate to `http://localhost:5173`.

---

## Bonus: Model Context Protocol (MCP) Server
To use Claude Desktop to query or upload files in your drive:
Add this configuration to your local `claude_desktop_config.json` (under `%APPDATA%\Claude\` on Windows):

```json
{
  "mcpServers": {
    "dobby-drive": {
      "command": "node",
      "args": [
        "C:/absolute/path/to/My_Drive/backend/mcp-server.js"
      ],
      "env": {
        "MONGODB_URI": "your_mongodb_atlas_connection_string"
      }
    }
  }
}
```
