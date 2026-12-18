// Test script to verify notification creation works
import pushNotificationService from "../src/tms/notification/service/pushNotification.service.js";
import Employee from "../src/tms/employee/models/employee.model.js";
import User from "../src/user/models/user.model.js";
import Project from "../src/tms/project/models/project.models.js";
import Task from "../src/tms/task/models/task.models.js";

async function testNotificationCreation() {
  try {
    console.log("🧪 Testing Notification Creation...\n");
    
    // Get a recent task
    const task = await Task.findOne({
      order: [['createdAt', 'DESC']]
    });
    
    if (!task) {
      console.log("❌ No tasks found in database");
      process.exit(1);
    }
    
    console.log(`Found task: "${task.title}"`);
    console.log(`Task ID: ${task.id}`);
    console.log(`Assigned to: ${task.assigned_to}\n`);
    
    // Get the employee
    const employee = await Employee.findByPk(task.assigned_to);
    if (!employee) {
      console.log("❌ Employee not found");
      process.exit(1);
    }
    
    console.log(`Employee: ${employee.name} (${employee.email})\n`);
    
    // Get the project
    const project = await Project.findByPk(task.project_id);
    if (!project) {
      console.log("❌ Project not found");
      process.exit(1);
    }
    
    console.log(`Project: ${project.name}\n`);
    
    // Get the creator
    const creator = await User.findByPk(task.created_by);
    console.log(`Creator: ${creator?.username || 'Unknown'}\n`);
    
    console.log("=" .repeat(70));
    console.log("\n📨 Calling pushNotificationService.notifyTaskCreated()...\n");
    
    const result = await pushNotificationService.notifyTaskCreated(
      task,
      employee,
      creator,
      project
    );
    
    console.log("\n✅ Notification service returned:");
    console.log(JSON.stringify(result, null, 2));
    
    if (result && result.notification) {
      console.log("\n✅ SUCCESS! Notification was created:");
      console.log(`   Notification ID: ${result.notification.id}`);
      console.log(`   User ID: ${result.notification.user_id}`);
      console.log(`   Email: ${result.notification.user_email}`);
      console.log(`   Is Sent: ${result.notification.is_sent}`);
      console.log(`   Push Result: sent=${result.pushResult?.sent}, failed=${result.pushResult?.failed}`);
    } else if (result === null) {
      console.log("\n⚠️  Notification service returned null");
      console.log("   This means no User account was found for the employee");
    } else {
      console.log("\n⚠️  Unexpected result");
    }
    
    process.exit(0);
  } catch (error) {
    console.error("\n❌ Error:", error.message);
    console.error(error.stack);
    process.exit(1);
  }
}

testNotificationCreation();
