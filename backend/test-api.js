const http = require('http');

const PORT = 5000;
const BASE_URL = `http://localhost:${PORT}/api`;

// Helper to make HTTP requests
function request(path, method, body = null, token = null, isMultipart = false, boundary = '') {
  return new Promise((resolve, reject) => {
    const headers = {};
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    
    if (isMultipart) {
      headers['Content-Type'] = `multipart/form-data; boundary=${boundary}`;
    } else if (body) {
      headers['Content-Type'] = 'application/json';
    }

    const options = {
      hostname: 'localhost',
      port: PORT,
      path: `/api${path}`,
      method: method,
      headers: headers
    };

    const req = http.request(options, (res) => {
      let data = '';
      res.on('data', (chunk) => {
        data += chunk;
      });
      res.on('end', () => {
        try {
          const parsed = JSON.parse(data);
          resolve({ status: res.statusCode, data: parsed });
        } catch (e) {
          resolve({ status: res.statusCode, raw: data });
        }
      });
    });

    req.on('error', (err) => {
      reject(err);
    });

    if (body) {
      if (isMultipart) {
        req.write(body);
      } else {
        req.write(JSON.stringify(body));
      }
    }
    req.end();
  });
}

// Helper to build a mock multipart form data body for image upload
function buildMultipartImage(name, filename, fileContentBase64, parentFolderId = null) {
  const boundary = '----WebKitFormBoundary7MA4YWxkTrZu0gW';
  let body = '';
  
  // name field
  body += `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="name"\r\n\r\n`;
  body += `${name}\r\n`;
  
  // folder field
  if (parentFolderId) {
    body += `--${boundary}\r\n`;
    body += `Content-Disposition: form-data; name="folder"\r\n\r\n`;
    body += `${parentFolderId}\r\n`;
  }
  
  // file field
  body += `--${boundary}\r\n`;
  body += `Content-Disposition: form-data; name="image"; filename="${filename}"\r\n`;
  body += `Content-Type: image/png\r\n\r\n`;
  body += Buffer.from(fileContentBase64, 'base64').toString('binary');
  body += `\r\n`;
  
  body += `--${boundary}--\r\n`;
  
  return {
    body: Buffer.from(body, 'binary'),
    boundary
  };
}

async function runTests() {
  console.log('=== Starting Dobby Drive API Integration Tests ===');

  try {
    const timestamp = Date.now();
    const user1Name = `alice_${timestamp}`;
    const user2Name = `bob_${timestamp}`;

    // 1. Register Alice
    console.log('\n[Test 1] Registering User Alice...');
    const signupAlice = await request('/auth/signup', 'POST', {
      username: user1Name,
      email: `${user1Name}@example.com`,
      password: 'alicepassword'
    });
    if (signupAlice.status !== 200) throw new Error(`Signup failed: ${JSON.stringify(signupAlice)}`);
    const aliceToken = signupAlice.data.token;
    console.log('  Alice registered successfully! Token generated.');

    // 2. Register Bob
    console.log('\n[Test 2] Registering User Bob...');
    const signupBob = await request('/auth/signup', 'POST', {
      username: user2Name,
      email: `${user2Name}@example.com`,
      password: 'bobpassword'
    });
    if (signupBob.status !== 200) throw new Error(`Signup failed: ${JSON.stringify(signupBob)}`);
    const bobToken = signupBob.data.token;
    console.log('  Bob registered successfully! Token generated.');

    // 3. Create Root Folder A (Alice)
    console.log('\n[Test 3] Alice creating Root Folder "Folder A"...');
    const folderA = await request('/folders', 'POST', { name: 'Folder A' }, aliceToken);
    if (folderA.status !== 200) throw new Error(`Folder A creation failed: ${JSON.stringify(folderA)}`);
    const folderAId = folderA.data._id;
    console.log(`  "Folder A" created with ID: ${folderAId}`);

    // 4. Upload Image 1 into Folder A (Alice) - Size 1000 bytes (using dummy base64 of 1000 'A's)
    console.log('\n[Test 4] Alice uploading "Image 1" (1000 bytes) into "Folder A"...');
    const mockImage1Base64 = Buffer.alloc(1000, 'A').toString('base64');
    const multipart1 = buildMultipartImage('Image 1', 'img1.png', mockImage1Base64, folderAId);
    
    const uploadImage1 = await request('/images', 'POST', multipart1.body, aliceToken, true, multipart1.boundary);
    if (uploadImage1.status !== 200) throw new Error(`Image 1 upload failed: ${JSON.stringify(uploadImage1)}`);
    console.log(`  "Image 1" uploaded successfully! Size: ${uploadImage1.data.size} bytes.`);

    // 5. Create Nested Folder B inside Folder A (Alice)
    console.log('\n[Test 5] Alice creating Nested Folder "Folder B" inside "Folder A"...');
    const folderB = await request('/folders', 'POST', { name: 'Folder B', parent: folderAId }, aliceToken);
    if (folderB.status !== 200) throw new Error(`Folder B creation failed: ${JSON.stringify(folderB)}`);
    const folderBId = folderB.data._id;
    console.log(`  "Folder B" created with ID: ${folderBId}`);

    // 6. Upload Image 2 into Folder B (Alice) - Size 2000 bytes
    console.log('\n[Test 6] Alice uploading "Image 2" (2000 bytes) into "Folder B"...');
    const mockImage2Base64 = Buffer.alloc(2000, 'B').toString('base64');
    const multipart2 = buildMultipartImage('Image 2', 'img2.png', mockImage2Base64, folderBId);
    
    const uploadImage2 = await request('/images', 'POST', multipart2.body, aliceToken, true, multipart2.boundary);
    if (uploadImage2.status !== 200) throw new Error(`Image 2 upload failed: ${JSON.stringify(uploadImage2)}`);
    console.log(`  "Image 2" uploaded successfully! Size: ${uploadImage2.data.size} bytes.`);

    // 7. Verify Folder Size Propagation
    console.log('\n[Test 7] Verifying folder size propagation...');
    
    // Get folder list at root (Folder A size)
    const rootContents = await request('/folders', 'GET', null, aliceToken);
    const retrievedFolderA = rootContents.data.folders.find(f => f._id === folderAId);
    console.log(`  Folder A reported size: ${retrievedFolderA.size} bytes (Expected: 3000 bytes: 1000 in A + 2000 in B)`);
    if (retrievedFolderA.size !== 3000) {
      throw new Error(`Size validation failed for Folder A. Got ${retrievedFolderA.size}, expected 3000.`);
    }

    // Get folder details for Folder A (Folder B size)
    const folderAContents = await request(`/folders/${folderAId}`, 'GET', null, aliceToken);
    const retrievedFolderB = folderAContents.data.folders.find(f => f._id === folderBId);
    console.log(`  Folder B reported size: ${retrievedFolderB.size} bytes (Expected: 2000 bytes)`);
    if (retrievedFolderB.size !== 2000) {
      throw new Error(`Size validation failed for Folder B. Got ${retrievedFolderB.size}, expected 2000.`);
    }
    console.log('  Sizing calculations validated successfully!');

    // 8. Test Isolation: Bob cannot view Alice's folders or images
    console.log('\n[Test 8] Testing user-specific access isolation...');
    
    // Bob tries to get Folder A details
    const bobFolderAAccess = await request(`/folders/${folderAId}`, 'GET', null, bobToken);
    console.log(`  Bob attempts to access Folder A. Status code: ${bobFolderAAccess.status} (Expected: 404)`);
    if (bobFolderAAccess.status !== 404) {
      throw new Error('Isolation failed! Bob was able to access Alice\'s folder.');
    }

    // Bob tries to load Alice's Image 1
    const img1Id = uploadImage1.data._id;
    const bobImageAAccess = await request(`/images/${img1Id}`, 'GET', null, bobToken);
    console.log(`  Bob attempts to access Image 1. Status code: ${bobImageAAccess.status} (Expected: 403)`);
    if (bobImageAAccess.status !== 403) {
      throw new Error('Isolation failed! Bob was able to access Alice\'s image.');
    }
    console.log('  Isolation tests passed! Users can only see their own folders/images.');

    // 9. Test Cascading Deletion
    console.log('\n[Test 9] Testing cascading folder delete...');
    const deleteFolderA = await request(`/folders/${folderAId}`, 'DELETE', null, aliceToken);
    if (deleteFolderA.status !== 200) throw new Error(`Folder A deletion failed: ${JSON.stringify(deleteFolderA)}`);
    console.log('  Folder A and all nested contents deleted by Alice.');

    // Verify Folder B and images are deleted
    const folderBCheck = await request(`/folders/${folderBId}`, 'GET', null, aliceToken);
    console.log(`  Alice attempts to access deleted Folder B. Status: ${folderBCheck.status} (Expected: 404)`);
    if (folderBCheck.status !== 404) {
      throw new Error('Cascading delete failed! Folder B still exists.');
    }
    console.log('  Cascading delete validated successfully!');

    console.log('\n=== ALL TESTS PASSED SUCCESSFULLY! ===');
    process.exit(0);

  } catch (err) {
    console.error('\n=== TEST FAILED ===');
    console.error(err.message);
    process.exit(1);
  }
}

// Give server 2 seconds to fail database connection and transition to mock router
setTimeout(runTests, 2000);
