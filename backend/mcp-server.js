const mongoose = require('mongoose');
const User = require('./models/User');
const Folder = require('./models/Folder');
const Image = require('./models/Image');
require('dotenv').config();

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/dobby-drive';

// Connect to MongoDB
mongoose.connect(MONGODB_URI)
  .then(() => console.error('Connected to MongoDB for MCP'))
  .catch(err => {
    console.error('Failed to connect to MongoDB:', err);
    process.exit(1);
  });

let mcpUser = null;

// Ensure default MCP user exists
async function ensureMcpUser() {
  try {
    mcpUser = await User.findOne({ username: 'mcp_user' });
    if (!mcpUser) {
      mcpUser = new User({
        username: 'mcp_user',
        email: 'mcp_user@dobbydrive.local',
        password: 'mcp_secure_password_123' // Will be hashed by pre-save hook
      });
      await mcpUser.save();
      console.error('Created default mcp_user');
    }
  } catch (err) {
    console.error('Error ensuring MCP user:', err);
  }
}

ensureMcpUser();

// Stream buffer to parse incoming lines
let buffer = '';
process.stdin.setEncoding('utf8');

process.stdin.on('data', (chunk) => {
  buffer += chunk;
  let lineEnd;
  while ((lineEnd = buffer.indexOf('\n')) !== -1) {
    const line = buffer.slice(0, lineEnd).trim();
    buffer = buffer.slice(lineEnd + 1);
    if (line) {
      handleRequest(line);
    }
  }
});

async function handleRequest(line) {
  try {
    const request = JSON.parse(line);
    if (request.method === 'initialize') {
      sendResponse(request.id, {
        protocolVersion: '2024-11-05',
        capabilities: {
          tools: {}
        },
        serverInfo: {
          name: 'dobby-drive-mcp',
          version: '1.0.0'
        }
      });
    } else if (request.method === 'tools/list') {
      sendResponse(request.id, {
        tools: [
          {
            name: 'list_contents',
            description: 'List folders and images inside a folder. Set folderId to null or empty for root.',
            inputSchema: {
              type: 'object',
              properties: {
                folderId: { type: 'string', description: 'The folder ID to list, or null for root' }
              }
            }
          },
          {
            name: 'create_folder',
            description: 'Create a new folder inside the drive.',
            inputSchema: {
              type: 'object',
              properties: {
                name: { type: 'string', description: 'Folder name' },
                parentId: { type: 'string', description: 'Parent folder ID, or null for root' }
              },
              required: ['name']
            }
          },
          {
            name: 'upload_image',
            description: 'Upload an image by providing its base64 encoded data.',
            inputSchema: {
              type: 'object',
              properties: {
                name: { type: 'string', description: 'Display name of the image (without extension)' },
                base64Data: { type: 'string', description: 'Base64 encoded string of image data' },
                contentType: { type: 'string', description: 'MIME content type, e.g. image/png, image/jpeg' },
                folderId: { type: 'string', description: 'Parent folder ID, or null for root' }
              },
              required: ['name', 'base64Data', 'contentType']
            }
          }
        ]
      });
    } else if (request.method === 'tools/call') {
      const { name, arguments: args } = request.params;
      const result = await executeTool(name, args);
      sendResponse(request.id, result);
    } else {
      // Unknown method
      sendError(request.id, -32601, `Method not found: ${request.method}`);
    }
  } catch (err) {
    sendError(null, -32700, `Parse error: ${err.message}`);
  }
}

async function executeTool(name, args) {
  if (!mcpUser) {
    await ensureMcpUser();
    if (!mcpUser) {
      return { content: [{ type: 'text', text: 'Error: MCP User not initialized' }], isError: true };
    }
  }

  try {
    if (name === 'list_contents') {
      const folderId = args.folderId === 'null' || !args.folderId ? null : args.folderId;
      
      const folders = await Folder.find({ owner: mcpUser._id, parent: folderId });
      const images = await Image.find({ owner: mcpUser._id, folder: folderId }).select('-data');

      // Get folder sizes
      const foldersWithSizes = await Promise.all(folders.map(async (folder) => {
        const sizeResult = await Image.aggregate([
          { $match: { owner: folder.owner, ancestors: folder._id } },
          { $group: { _id: null, totalSize: { $sum: '$size' } } }
        ]);
        const totalSize = sizeResult.length > 0 ? sizeResult[0].totalSize : 0;
        return {
          id: folder._id,
          name: folder.name,
          size: `${(totalSize / 1024).toFixed(1)} KB`,
          type: 'folder'
        };
      }));

      const formattedImages = images.map(img => ({
        id: img._id,
        name: img.name,
        size: `${(img.size / 1024).toFixed(1)} KB`,
        contentType: img.contentType,
        type: 'image'
      }));

      const contents = [...foldersWithSizes, ...formattedImages];

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(contents, null, 2)
          }
        ]
      };
    } else if (name === 'create_folder') {
      const { name: folderName, parentId } = args;
      let ancestors = [];
      const parent = parentId === 'null' || !parentId ? null : parentId;

      if (parent) {
        const parentFolder = await Folder.findOne({ _id: parent, owner: mcpUser._id });
        if (!parentFolder) {
          return { content: [{ type: 'text', text: 'Error: Parent folder not found' }], isError: true };
        }
        ancestors = [...parentFolder.ancestors, parentFolder._id];
      }

      const folder = new Folder({
        name: folderName,
        parent,
        owner: mcpUser._id,
        ancestors
      });

      await folder.save();
      return {
        content: [{ type: 'text', text: `Folder "${folderName}" created successfully with ID: ${folder._id}` }]
      };
    } else if (name === 'upload_image') {
      const { name: imageName, base64Data, contentType, folderId } = args;
      const folder = folderId === 'null' || !folderId ? null : folderId;
      let ancestors = [];

      if (folder) {
        const parentFolder = await Folder.findOne({ _id: folder, owner: mcpUser._id });
        if (!parentFolder) {
          return { content: [{ type: 'text', text: 'Error: Target folder not found' }], isError: true };
        }
        ancestors = [...parentFolder.ancestors, parentFolder._id];
      }

      // Decode base64 to buffer
      const bufferData = Buffer.from(base64Data, 'base64');

      const image = new Image({
        name: imageName,
        data: bufferData,
        contentType,
        size: bufferData.length,
        folder,
        owner: mcpUser._id,
        ancestors
      });

      await image.save();
      return {
        content: [{ type: 'text', text: `Image "${imageName}" (${(bufferData.length / 1024).toFixed(1)} KB) uploaded successfully under ID: ${image._id}` }]
      };
    }

    return { content: [{ type: 'text', text: `Unknown tool: ${name}` }], isError: true };
  } catch (err) {
    return { content: [{ type: 'text', text: `Error executing tool: ${err.message}` }], isError: true };
  }
}

function sendResponse(id, result) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, result }) + '\n');
}

function sendError(id, code, message) {
  process.stdout.write(JSON.stringify({ jsonrpc: '2.0', id, error: { code, message } }) + '\n');
}
