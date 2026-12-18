import Employee from "../src/tms/employee/models/employee.model.js";
import User from "../src/user/models/user.model.js";
import bcrypt from "bcrypt";
import { v4 as uuidv4 } from "uuid";
import { sequelize } from "../src/db/index.js";

async function createMissingUserAccounts() {
  try {
    console.log("🔍 Checking for employees without User accounts...\n");
    
    // Find all active employees
    const employees = await Employee.findAll({ 
      where: { is_active: true },
      order: [['createdAt', 'ASC']]
    });
    
    console.log(`📊 Found ${employees.length} active employees\n`);
    
    let created = 0;
    let skipped = 0;
    let errors = 0;
    
    for (const employee of employees) {
      try {
        // Check if User account exists
        const existingUser = await User.findOne({ 
          where: { email: employee.email } 
        });
        
        if (!existingUser) {
          // Create User account
          const tempPassword = employee.phone || Math.random().toString(36).slice(-8);
          const hashedPassword = await bcrypt.hash(tempPassword, 10);
          
          const newUser = await User.create({
            id: uuidv4(),
            role: "employee",
            username: employee.name,
            email: employee.email,
            phone: employee.phone || null,
            password: hashedPassword,
            is_active: true,
          });
          
          console.log(`✅ Created User account for: ${employee.name} (${employee.email})`);
          console.log(`   User ID: ${newUser.id}, Temp Password: ${tempPassword}\n`);
          created++;
        } else {
          console.log(`⏭️  User account already exists: ${employee.name} (${employee.email})`);
          console.log(`   User ID: ${existingUser.id}, Role: ${existingUser.role}\n`);
          skipped++;
        }
      } catch (error) {
        console.error(`❌ Error processing ${employee.email}:`, error.message, '\n');
        errors++;
      }
    }
    
    console.log(`\n${'='.repeat(60)}`);
    console.log(`📊 Summary:`);
    console.log(`   ✅ Created: ${created}`);
    console.log(`   ⏭️  Skipped: ${skipped}`);
    console.log(`   ❌ Errors: ${errors}`);
    console.log(`   📝 Total: ${employees.length}`);
    console.log(`${'='.repeat(60)}\n`);
    
    if (created > 0) {
      console.log(`⚠️  IMPORTANT: Notify the ${created} new users of their temporary passwords!`);
    }
    
    process.exit(0);
  } catch (error) {
    console.error("❌ Fatal Error:", error);
    process.exit(1);
  }
}

// Run the script
createMissingUserAccounts();
