// Script to create a test task and verify notifications are triggered
import Task from "../src/tms/task/models/task.models.js";
import Employee from "../src/tms/employee/models/employee.model.js";
import Project from "../src/tms/project/models/project.models.js";
import User from "../src/user/models/user.model.js";
import Notification from "../src/tms/notification/models/notification.model.js";
import taskService from "../src/tms/task/service/task.service.js";
import { v4 as uuidv4 } from "uuid";

async function createTestTask() {
  try {
    console.log("🧪 Creating Test Task to Verify Notifications...\n");
    
    // Get an employee
    const employee = await Employee.findOne({
      where: { is_active: true },
      order: [['createdAt', 'DESC']]
    });
    
    if (!employee) {
      console.log("❌ No employees found");
      process.exit(1);
    }
    
    console.log(`Employee: ${employee.name} (${employee.email})`);
    
    // Check if employee has User account
    const user = await User.findOne({ where: { email: employee.email } });
    if (!user) {
      console.log(`❌ Employee has no User account!`);
      console.log(`   Run: node scripts/createMissingUserAccounts.js`);
      process.exit(1);
    }
    
    console.log(`✅ User account exists: ${user.id} (${user.role})\n`);
    
    // Get a project
    const project = await Project.findOne({
      where: { is_active: true },
      order: [['createdAt', 'DESC']]
    });
    
    if (!project) {
      console.log("❌ No projects found");
      process.exit(1);
    }
    
    console.log(`Project: ${project.name}\n`);
    
    // Get admin user
    const admin = await User.findOne({
      where: { role: 'Super Admin' }
    });
    
    console.log("=" .repeat(70));
    console.log("\n📝 Creating task via taskService.create()...\n");
    
    // Create task using the service
    const taskData = {
      title: `Test Task - ${new Date().toLocaleString()}`,
      description: "This is a test task to verify notifications are working",
      project_id: project.id,
      assigned_to: employee.id,
      priority: "High",
      status: "Not Started"
    };
    
    const task = await taskService.create(taskData, admin);
    
    console.log(`✅ Task created: ${task.id}`);
    console.log(`   Title: ${task.title}`);
    console.log(`   Assigned to: ${employee.name}\n`);
    
    // Wait a bit for async notification creation
    console.log("⏳ Waiting 2 seconds for async notifications...\n");
    await new Promise(resolve => setTimeout(resolve, 2000));
    
    // Check if notification was created
    console.log("=" .repeat(70));
    console.log("\n🔍 Checking if notification was created...\n");
    
    const notification = await Notification.findOne({
      where: {
        task_id: task.id,
        user_id: user.id
      }
    });
    
    if (notification) {
      console.log("✅ SUCCESS! Notification was created:");
      console.log(`   Notification ID: ${notification.id}`);
      console.log(`   Type: ${notification.type}`);
      console.log(`   Title: ${notification.title}`);
      console.log(`   To: ${notification.user_email}`);
      console.log(`   Is Sent: ${notification.is_sent}`);
      console.log(`   Created: ${notification.createdAt}\n`);
      
      console.log("🎉 NOTIFICATION SYSTEM IS WORKING!\n");
      console.log("Next steps:");
      console.log("1. Employee needs to login to frontend");
      console.log("2. Grant notification permission");
      console.log("3. They will see this notification in the UI");
      console.log("4. Future tasks will also trigger push notifications");
    } else {
      console.log("❌ NOTIFICATION WAS NOT CREATED!");
      console.log("   Check backend logs for errors");
      console.log("   The async notification function might have failed silently");
    }
    
    process.exit(0);
  } catch (error) {
    console.error("\n❌ Error:", error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

createTestTask();
