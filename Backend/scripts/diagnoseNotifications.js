import Employee from "../src/tms/employee/models/employee.model.js";
import User from "../src/user/models/user.model.js";
import Notification from "../src/tms/notification/models/notification.model.js";
import PushSubscription from "../src/tms/notification/models/pushSubscription.model.js";
import Task from "../src/tms/task/models/task.models.js";
import { Op } from "sequelize";

console.log("🔍 EMPLOYEE NOTIFICATION DIAGNOSTIC TOOL\n");
console.log("=".repeat(70));

async function runDiagnostics() {
  try {
    // 1. Check Employee-User Mapping
    console.log("\n📋 1. CHECKING EMPLOYEE-USER MAPPING...\n");
    
    const employees = await Employee.findAll({
      where: { is_active: true },
      order: [['createdAt', 'DESC']],
      limit: 10
    });
    
    console.log(`Found ${employees.length} active employees:\n`);
    
    let employeesWithoutUsers = 0;
    for (const emp of employees) {
      const user = await User.findOne({ where: { email: emp.email } });
      
      if (!user) {
        console.log(`❌ ${emp.name} (${emp.email})`);
        console.log(`   NO USER ACCOUNT FOUND!`);
        console.log(`   Action: Run createMissingUserAccounts.js\n`);
        employeesWithoutUsers++;
      } else if (!user.is_active) {
        console.log(`⚠️  ${emp.name} (${emp.email})`);
        console.log(`   User account exists but is INACTIVE`);
        console.log(`   User ID: ${user.id}, Role: ${user.role}\n`);
      } else {
        console.log(`✅ ${emp.name} (${emp.email})`);
        console.log(`   User ID: ${user.id}, Role: ${user.role}\n`);
      }
    }
    
    // 2. Check Notifications
    console.log("=".repeat(70));
    console.log("\n📬 2. CHECKING RECENT NOTIFICATIONS...\n");
    
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const recentNotifications = await Notification.findAll({
      where: {
        createdAt: { [Op.gte]: sevenDaysAgo }
      },
      order: [['createdAt', 'DESC']],
      limit: 50
    });
    
    // Get employee user IDs
    const employeeUsers = await User.findAll({
      where: { role: 'employee', is_active: true }
    });
    const employeeUserIds = employeeUsers.map(u => u.id);
    
    const employeeNotifs = recentNotifications.filter(n => 
      employeeUserIds.includes(n.user_id)
    );
    
    console.log(`Total notifications (last 7 days): ${recentNotifications.length}`);
    console.log(`Employee notifications: ${employeeNotifs.length}\n`);
    
    if (employeeNotifs.length === 0) {
      console.log("⚠️  NO EMPLOYEE NOTIFICATIONS FOUND!");
      console.log("   This suggests notifications are not being created for employees.\n");
    } else {
      console.log("Recent employee notifications:");
      for (const n of employeeNotifs.slice(0, 5)) {
        const user = await User.findByPk(n.user_id);
        console.log(`  ${n.is_sent ? '✅' : '❌'} ${n.type}: ${n.title}`);
        console.log(`     To: ${user?.email || n.user_email}, Created: ${n.createdAt.toLocaleString()}`);
      }
      console.log();
    }
    
    // 3. Check Push Subscriptions
    console.log("=".repeat(70));
    console.log("\n🔔 3. CHECKING PUSH SUBSCRIPTIONS...\n");
    
    const allSubscriptions = await PushSubscription.findAll({
      order: [['createdAt', 'DESC']]
    });
    
    const activeSubscriptions = allSubscriptions.filter(s => s.is_active);
    
    let employeeSubscriptions = [];
    for (const sub of allSubscriptions) {
      const user = await User.findByPk(sub.user_id);
      if (user && user.role === 'employee') {
        employeeSubscriptions.push({ ...sub.toJSON(), user });
      }
    }
    
    console.log(`Total subscriptions: ${allSubscriptions.length}`);
    console.log(`Active subscriptions: ${activeSubscriptions.length}`);
    console.log(`Employee subscriptions: ${employeeSubscriptions.length}\n`);
    
    if (employeeSubscriptions.length === 0) {
      console.log("⚠️  NO EMPLOYEE PUSH SUBSCRIPTIONS FOUND!");
      console.log("   Employees need to:");
      console.log("   1. Login to the frontend");
      console.log("   2. Grant notification permission");
      console.log("   3. The app will auto-subscribe them\n");
    } else {
      console.log("Employee subscriptions:");
      employeeSubscriptions.forEach(s => {
        console.log(`  ${s.is_active ? '✅' : '❌'} ${s.user.email}`);
        console.log(`     Created: ${s.createdAt.toLocaleString()}`);
        console.log(`     Last used: ${s.last_used_at ? s.last_used_at.toLocaleString() : 'Never'}`);
      });
      console.log();
    }
    
    // 4. Check Recent Task Assignments
    console.log("=".repeat(70));
    console.log("\n📝 4. CHECKING RECENT TASK ASSIGNMENTS...\n");
    
    const recentTasks = await Task.findAll({
      where: {
        createdAt: { [Op.gte]: sevenDaysAgo }
      },
      order: [['createdAt', 'DESC']],
      limit: 10
    });
    
    console.log(`Recent tasks (last 7 days): ${recentTasks.length}\n`);
    
    for (const task of recentTasks) {
      const assignee = await Employee.findByPk(task.assigned_to);
      if (!assignee) continue;
      
      const user = await User.findOne({ where: { email: assignee.email } });
      const notification = await Notification.findOne({
        where: {
          task_id: task.id,
          user_id: user?.id
        }
      });
      
      console.log(`Task: "${task.title}"`);
      console.log(`  Assigned to: ${assignee.name} (${assignee.email})`);
      console.log(`  User account: ${user ? `✅ ${user.id}` : '❌ NOT FOUND'}`);
      console.log(`  Notification: ${notification ? `✅ Created (sent: ${notification.is_sent})` : '❌ NOT CREATED'}`);
      console.log();
    }
    
    // 5. Summary and Recommendations
    console.log("=".repeat(70));
    console.log("\n📊 SUMMARY & RECOMMENDATIONS\n");
    
    const issues = [];
    const recommendations = [];
    
    if (employeesWithoutUsers > 0) {
      issues.push(`${employeesWithoutUsers} employees without User accounts`);
      recommendations.push("Run: node scripts/createMissingUserAccounts.js");
    }
    
    if (employeeNotifs.length === 0 && recentTasks.length > 0) {
      issues.push("No employee notifications found despite recent tasks");
      recommendations.push("Check backend logs when creating tasks");
      recommendations.push("Verify task.service.js is calling pushNotificationService.notifyTaskCreated()");
    }
    
    if (employeeSubscriptions.length === 0) {
      issues.push("No employee push subscriptions");
      recommendations.push("Employees need to login and grant notification permission");
    }
    
    const inactiveEmployeeSubscriptions = employeeSubscriptions.filter(s => !s.is_active);
    if (inactiveEmployeeSubscriptions.length > 0) {
      issues.push(`${inactiveEmployeeSubscriptions.length} inactive employee subscriptions`);
      recommendations.push("Employees should clear browser data and re-subscribe");
    }
    
    if (issues.length === 0) {
      console.log("✅ NO CRITICAL ISSUES FOUND!\n");
      console.log("If notifications still aren't working:");
      console.log("1. Check backend logs for errors");
      console.log("2. Test with: POST /api/notifications/push/test-employee");
      console.log("3. Check browser console for frontend errors");
      console.log("4. Run: GET /api/notifications/push/diagnostics");
    } else {
      console.log("❌ ISSUES FOUND:\n");
      issues.forEach((issue, i) => {
        console.log(`${i + 1}. ${issue}`);
      });
      
      console.log("\n💡 RECOMMENDATIONS:\n");
      recommendations.forEach((rec, i) => {
        console.log(`${i + 1}. ${rec}`);
      });
    }
    
    console.log("\n" + "=".repeat(70));
    console.log("\n✅ Diagnostic complete!\n");
    
    process.exit(0);
  } catch (error) {
    console.error("\n❌ Error running diagnostics:", error);
    console.error(error.stack);
    process.exit(1);
  }
}

// Run diagnostics
runDiagnostics();
