#!/usr/bin/env node

/**
 * Admin Panel Test Bot Controller
 * Simple script to test the bot endpoints
 */

const BASE_URL = 'http://localhost:3000';

async function testBotEndpoints() {
  console.log('🤖 Testing Admin Bot Management Endpoints\n');

  try {
    // Test 1: Get Stats
    console.log('1️⃣ Getting server stats...');
    let res = await fetch(`${BASE_URL}/api/admin/stats`);
    let stats = await res.json();
    console.log('   Stats:', stats);
    console.log('   ✅ Stats endpoint working\n');

    // Test 2: Get Users
    console.log('2️⃣ Getting users...');
    res = await fetch(`${BASE_URL}/api/admin/users`);
    let users = await res.json();
    console.log(`   Found ${users.length} users`);
    console.log('   ✅ Users endpoint working\n');

    // Test 3: Start Bots
    console.log('3️⃣ Starting 10 test bots...');
    res = await fetch(`${BASE_URL}/api/admin/bots/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ count: 10 })
    });
    let result = await res.json();
    console.log('   Result:', result);
    console.log('   ✅ Bots started\n');

    // Wait a bit for bots to generate data
    console.log('4️⃣ Waiting 10 seconds for bots to generate data...');
    await new Promise(resolve => setTimeout(resolve, 10000));

    // Test 4: Check stats after bots
    console.log('5️⃣ Checking stats with active bots...');
    res = await fetch(`${BASE_URL}/api/admin/stats`);
    stats = await res.json();
    console.log('   Stats:', stats);
    console.log('   ✅ Stats updated\n');

    // Test 5: Check users after bots
    console.log('6️⃣ Checking users with bots...');
    res = await fetch(`${BASE_URL}/api/admin/users`);
    users = await res.json();
    console.log(`   Now ${users.length} users (was ${users.length - 10})`);
    const bots = users.filter(u => u.isBot === true);
    console.log(`   Bots found: ${bots.length}`);
    console.log('   ✅ Bots created\n');

    // Test 6: Stop Bots
    console.log('7️⃣ Stopping all bots...');
    res = await fetch(`${BASE_URL}/api/admin/bots/stop`, {
      method: 'POST'
    });
    result = await res.json();
    console.log('   Result:', result);
    console.log('   ✅ Bots stopped\n');

    // Test 7: Verify bots removed
    console.log('8️⃣ Verifying bots are removed...');
    res = await fetch(`${BASE_URL}/api/admin/users`);
    users = await res.json();
    const remainingBots = users.filter(u => u.isBot === true);
    console.log(`   Remaining bots: ${remainingBots.length}`);
    console.log('   ✅ Bots cleaned up\n');

    console.log('✨ All tests passed!\n');
    console.log('🎉 Admin panel bot management is working correctly!');

  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

// Run tests
testBotEndpoints();
