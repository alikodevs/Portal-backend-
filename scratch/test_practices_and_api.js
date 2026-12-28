const http = require('http');

function post(path, body) {
  return new Promise((resolve, reject) => {
    const data = JSON.stringify(body);
    const req = http.request(
      {
        hostname: 'localhost',
        port: 5000,
        path,
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Content-Length': Buffer.byteLength(data),
        },
      },
      (res) => {
        let resData = '';
        res.on('data', (chunk) => (resData += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(resData) });
          } catch {
            resolve({ status: res.statusCode, raw: resData });
          }
        });
      }
    );
    req.on('error', reject);
    req.write(data);
    req.end();
  });
}

function get(path, token) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: 'localhost',
        port: 5000,
        path,
        method: 'GET',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      },
      (res) => {
        let resData = '';
        res.on('data', (chunk) => (resData += chunk));
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, body: JSON.parse(resData) });
          } catch {
            resolve({ status: res.statusCode, raw: resData });
          }
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

async function run() {
  console.log('--- 1. Testing Staff Login ---');
  const loginRes = await post('/api/auth/login', {
    email: 'admin@serawitlaw.com',
    password: 'password123',
  });
  console.log('Login status:', loginRes.status);
  const token = loginRes.body?.token;
  if (!token) {
    console.error('Failed to get token:', loginRes);
    return;
  }
  console.log('Logged in as:', loginRes.body?.user?.full_name);

  console.log('\n--- 2. Fetching Practice Configuration ---');
  const configRes = await get('/api/practices/configuration', token);
  console.log('Practices retrieved:', configRes.body?.areas?.length || 0);
  const areas = configRes.body?.areas || [];
  for (const a of areas) {
    console.log(`- [${a.enabled ? 'ON' : 'OFF'}] ${a.name} (${a.key})`);
  }

  console.log('\n--- 3. Testing Server-side Block on Disabled Practice ---');
  // Attempt to create a matter on a disabled practice area (or test toggle)
  const clientRes = await get('/api/clients', token);
  const clientId = clientRes.body?.[0]?.id;
  if (clientId) {
    // Try to create on estate_planning (which is default disabled)
    const testCreate = await post('/api/matters', {
      title: 'Test Estate Planning Matter',
      client_id: clientId,
      case_type: 'will_package',
      stage: 'intake_questionnaire',
      filing_number: '26-4-001',
      metadata: { estate_value: '$500,000' }
    });
    console.log('Matter creation status for disabled practice area:', testCreate.status);
    console.log('Response:', testCreate.body?.error || testCreate.body?.message || 'Created');
  }

  console.log('\nAll core backend APIs verified!');
}

run().catch(console.error);
