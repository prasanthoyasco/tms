// src/services/attendance.service.js
import { Op, UniqueConstraintError } from 'sequelize';
import { v4 as uuidv4 } from 'uuid';
import Attendance from '../models/attendance.model.js';
import User from '../../../user/models/user.model.js';
import UserPreference from '../../../user/models/userPreference.model.js';
import Employee from '../models/employee.model.js';
import Task from '../../task/models/task.models.js';
import TaskAssignee from '../../task/models/taskAssignee.model.js';
import { parsePaginationAndSort } from '../../../utils/pagination.js';
import activityLogService from '../../activity/activityLog.service.js';

const ATTENDANCE_SORT_FIELDS = ['date', 'createdAt', 'updatedAt', 'duration_hours', 'sign_in', 'sign_out'];

async function getEmployeeTaskScope(employeeId, transaction = undefined) {
    const assignedRows = await TaskAssignee.findAll({
        where: { employee_id: employeeId },
        attributes: ['task_id'],
        raw: true,
        transaction,
    });
    const taskIds = assignedRows.map((r) => r.task_id);
    return taskIds.length > 0
        ? { [Op.or]: [{ id: { [Op.in]: taskIds } }, { assigned_to: employeeId }] }
        : { assigned_to: employeeId };
}
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc.js';
import timezone from 'dayjs/plugin/timezone.js';
import '../models/index.js'; // ensure model associations/load
import nodemailer from 'nodemailer';

dayjs.extend(utc);
dayjs.extend(timezone);

const DEFAULT_TZ = process.env.DEFAULT_TIMEZONE || 'Asia/Kolkata';

async function resolveUserTimezone(userOrEmail) {
    try {
        let userId = typeof userOrEmail === 'object' ? userOrEmail?.id : null;
        if (!userId) {
            const email = typeof userOrEmail === 'string' ? userOrEmail : userOrEmail?.email;
            if (email) {
                const u = await User.findOne({ where: { email }, attributes: ['id'] });
                userId = u?.id || null;
            }
        }
        if (userId) {
            const pref = await UserPreference.findByPk(userId, { attributes: ['timezone'] });
            if (pref?.timezone) return pref.timezone;
        }
    } catch {
        // fall through to default timezone
    }
    return DEFAULT_TZ;
}

const pad = (n) => String(n).padStart(2, '0');
function nowUtcIso() {
    return new Date().toISOString();
}
function parseToDate(dateOnly /* 'YYYY-MM-DD' or Date */, timeLike, tz = DEFAULT_TZ) {
    if (!timeLike) return null;
    const isoGuess = /^\d{4}-\d{2}-\d{2}T/;
    if (typeof timeLike === 'string' && isoGuess.test(timeLike)) {
        const d = dayjs(timeLike).toDate();
        if (!isNaN(d)) return d;
    }
    const dateStr =
        typeof dateOnly === 'string'
            ? dateOnly
            : dateOnly instanceof Date
                ? dayjs(dateOnly).format('YYYY-MM-DD')
                : dayjs().tz(tz).format('YYYY-MM-DD');

    const t = String(timeLike);
    const parts = t.split(':');
    const hh = pad(parseInt(parts[0] || '0', 10));
    const mm = pad(parseInt(parts[1] || '0', 10));
    const ss = pad(parseInt(parts[2] || '0', 10));
    const local = `${dateStr}T${hh}:${mm}:${ss}`;
    try {
        return dayjs.tz(local, tz).toDate();
    } catch {
        return dayjs.tz(local, DEFAULT_TZ).toDate();
    }
}
function formatTimeHHMMSS(d, tz = DEFAULT_TZ) {
    if (!d) return null;
    try {
        return dayjs(d).tz(tz).format('HH:mm:ss');
    } catch {
        return dayjs(d).utc().format('HH:mm:ss');
    }
}
function computeDurationAndSigns(checkTimes = [], dateStr, tz = DEFAULT_TZ) {
    let totalMs = 0;
    let earliest = null;
    let latest = null;
    for (const entry of checkTimes) {
        if (!entry) continue;
        const { check_in, check_out } = entry;
        if (!check_in || !check_out) continue;
        const inDate = parseToDate(dateStr, check_in, tz);
        let outDate = parseToDate(dateStr, check_out, tz);
        if (!inDate || !outDate) continue;
        if (outDate.getTime() < inDate.getTime()) {
            outDate = new Date(outDate.getTime() + 24 * 3600 * 1000);
        }
        const diff = outDate.getTime() - inDate.getTime();
        if (diff > 0) totalMs += diff;
        if (!earliest || inDate.getTime() < earliest.getTime()) earliest = inDate;
        if (!latest || outDate.getTime() > latest.getTime()) latest = outDate;
    }
    const durationHours = Math.round((totalMs / (1000 * 60 * 60)) * 100) / 100;
    return {
        duration_hours: durationHours,
        sign_in: earliest ? formatTimeHHMMSS(earliest, tz) : null,
        sign_out: latest ? formatTimeHHMMSS(latest, tz) : null,
    };
}
function findLastOpenIndex(checkTimes = []) {
    for (let i = checkTimes.length - 1; i >= 0; i--) {
        const e = checkTimes[i];
        if (e && e.check_in && !e.check_out) return i;
    }
    return -1;
}

/**
 * Helper: create transporter from env
 */
function createTransporter() {
    // You may already have a transporter module in your project — swap this if needed.
    const host = process.env.SMTP_HOST;
    const port = process.env.SMTP_PORT ? Number(process.env.SMTP_PORT) : undefined;
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASS;
    const secure = process.env.SMTP_SECURE === 'true' || (port === 465);

    if (!host || !user || !pass) {
        console.warn('SMTP config incomplete: mailer will likely fail (SMTP_HOST/SMTP_USER/SMTP_PASS).');
    }

    return nodemailer.createTransport({
        host,
        port,
        secure,
        auth: user && pass ? { user, pass } : undefined,
    });
}

const VERIFIED_SENDER = process.env.VERIFIED_SENDER || process.env.SMTP_FROM || 'task.ateliermanagement@gmail.com';

/**
 * Helper: resolve super admin emails
 * Strategy:
 *  - First try Employee table: role === 'super_admin' OR is_super_admin === true
 *  - Then fallback to env SUPER_ADMIN_EMAILS (comma separated)
 */
async function getSuperAdminEmails() {
    try {
        const admins = await User.findAll({
            where: {
                [Op.or]: [
                    { role: 'super_admin' },
                ],
            },
            attributes: ['email'],
        });
        const emails = admins.map((a) => a.email).filter(Boolean);
        if (emails.length) return emails;
    } catch (err) {
        console.error('Failed to query super admins from DB:', err?.message || err);
    }

    const envList = process.env.SUPER_ADMIN_EMAILS;
    if (envList) {
        return envList.split(',').map((s) => s.trim()).filter(Boolean);
    }
    return [];
}

const transporter = createTransporter();

const attendanceService = {
    async create(data, user) {
    const sequelize = Attendance.sequelize || null;
    const transaction = sequelize ? await sequelize.transaction() : null;

    try {
        const required = ['employee_id', 'date'];
        for (const f of required) {
            if (!data[f]) throw new Error(`${f} is required`);
        }

        const emp = await Employee.findByPk(data.employee_id, { transaction });
        if (!emp) throw new Error('Employee not found');
        const userTz = await resolveUserTimezone(user || emp.email);

        const where = { employee_id: data.employee_id, date: data.date };

        // findOrCreate to avoid duplicates
        let existing;
        try {
            const defaults = {
                id: uuidv4(),
                employee_id: data.employee_id,
                date: data.date,
                check_time: [], // model setter will stringify when needed
                duration_hours: 0,
                is_active: typeof data.is_active === 'boolean' ? data.is_active : true,
                created_by: user?.id || null, // changed to snake_case
            };
            const [row] = await Attendance.findOrCreate({
                where,
                defaults,
                transaction,
            });
            existing = row;
        } catch (e) {
            if (e instanceof UniqueConstraintError) {
                if (transaction) {
                    try {
                        await transaction.rollback();
                    } catch (_) { }
                }
                existing = await Attendance.findOne({ where });
                if (!existing) throw e;
            } else {
                throw e;
            }
        }

        // use transaction for update stage
        let updateTransaction = transaction;
        if (!updateTransaction && sequelize) {
            updateTransaction = await sequelize.transaction();
        }

        try {
            const replaceChecks =
                data.replace_check_time === true && Array.isArray(data.check_time) && data.check_time.length > 0;

            // build actions (normalized to UTC ISO timestamps)
            const actions = [];
            if (data.action) {
                const act = String(data.action).toLowerCase();
                const rawTime = data.time || nowUtcIso();
                const parsed = parseToDate(existing.date, rawTime, userTz);
                const t = parsed ? parsed.toISOString() : nowUtcIso();
                if (act === 'sign_in') actions.push({ type: 'sign_in', time: t });
                else if (act === 'check_in') actions.push({ type: 'in', time: t });
                else if (act === 'check_out') actions.push({ type: 'out', time: t });
                else if (act === 'sign_out') actions.push({ type: 'sign_out', time: t });
            }
            if (data.check_in && !data.check_out) actions.push({ type: 'in', time: data.check_in });
            else if (data.check_out && !data.check_in) actions.push({ type: 'out', time: data.check_out });
            else if (data.check_in && data.check_out)
                actions.push({ type: 'pair', check_in: data.check_in, check_out: data.check_out });

            if (Array.isArray(data.check_time) && data.check_time.length) {
                for (const entry of data.check_time) {
                    const hasIn = !!entry.check_in;
                    const hasOut = !!entry.check_out;
                    if (hasIn && hasOut) actions.push({ type: 'pair', check_in: entry.check_in, check_out: entry.check_out });
                    else if (hasIn && !hasOut) actions.push({ type: 'in', time: entry.check_in });
                    else if (!hasIn && hasOut) actions.push({ type: 'out', time: entry.check_out });
                }
            }

            // ---- NEW: If a sign_out action is present, check for today's pending tasks ----
            const isSignOutAttempt = actions.some((a) => a.type === 'sign_out');

            if (isSignOutAttempt) {
                const dateStr = existing.date; // YYYY-MM-DD
                const taskScope = await getEmployeeTaskScope(existing.employee_id, updateTransaction);

                const pendingTask = await Task.findOne({
                    attributes: ['id', 'title'],
                    where: {
                        ...taskScope,
                        [Op.and]: [
                            Attendance.sequelize.where(
                                Attendance.sequelize.fn('DATE', Attendance.sequelize.col('due_date_and_time')),
                                dateStr
                            ),
                            {
                                [Op.or]: [
                                    { notes: { [Op.is]: null } },
                                    { notes: '' },
                                ],
                            },
                        ],
                    },
                    transaction: updateTransaction,
                });

                if (pendingTask) {
                    const err = new Error(
                        `Your task due today is not completed. Pending Task ID: ${pendingTask.id}`
                    );
                    err.code = 'PENDING_TASK';
                    err.taskId = pendingTask.id;
                    err.taskTitle = pendingTask.title;
                    throw err;
                }
            }

            // ---- end new check ----

            if (actions.length === 0) {
                if (updateTransaction) await updateTransaction.commit();
                const fresh = await Attendance.findByPk(existing.id, {
                    include: [{ model: Employee, as: 'employee', attributes: ['id', 'name', 'email', 'phone'] }],
                });
                return fresh;
            }

            // existing.check_time is normalized by model getter -> ALWAYS array
            let existingChecks = replaceChecks ? [] : Array.isArray(existing.check_time) ? [...existing.check_time] : [];

            let explicitSignIn = null;
            let explicitSignOut = null;

            for (const act of actions) {
                if (act.type === 'pair') {
                    const openIdx = findLastOpenIndex(existingChecks);
                    const hasIn = !!act.check_in;
                    const hasOut = !!act.check_out;

                    if (openIdx !== -1 && hasOut && !hasIn) {
                        existingChecks[openIdx].check_out = act.check_out;
                    } else if (openIdx !== -1 && hasOut && hasIn) {
                        existingChecks[openIdx].check_out = act.check_out;
                        try {
                            const closedIn = parseToDate(existing.date, existingChecks[openIdx].check_in);
                            const newIn = parseToDate(existing.date, act.check_in);
                            if (!closedIn || !newIn || newIn.getTime() > closedIn.getTime()) {
                                existingChecks.push({ check_in: act.check_in, check_out: act.check_out });
                            }
                        } catch (e) {
                            existingChecks.push({ check_in: act.check_in, check_out: act.check_out });
                        }
                    } else {
                        existingChecks.push({ check_in: act.check_in, check_out: act.check_out });
                    }
                } else if (act.type === 'in') {
                    const openIdx = findLastOpenIndex(existingChecks);
                    if (openIdx !== -1) throw new Error('You already checked in. Please check out before checking in again.');
                    existingChecks.push({ check_in: act.time });
                } else if (act.type === 'out') {
                    let openIdx = findLastOpenIndex(existingChecks);
                    if (openIdx === -1) {
                        const hasOrphanSignIn = existing.sign_in && !existing.sign_out;
                        if (hasOrphanSignIn) {
                            existingChecks.push({ check_in: existing.sign_in });
                            openIdx = existingChecks.length - 1;
                        }
                    }
                    if (openIdx === -1) throw new Error('No open check-in found. Please check in before checking out.');
                    existingChecks[openIdx].check_out = act.time;
                } else if (act.type === 'sign_in') {
                    const openIdx = findLastOpenIndex(existingChecks);
                    if (openIdx !== -1) {
                        throw new Error('You already checked in. Please sign out first.');
                    }

                    // NEW SESSION START
                    explicitSignIn = act.time;
                    explicitSignOut = null;
                    existingChecks.push({ check_in: act.time });
                } else if (act.type === 'sign_out') {
                    if (!existing.sign_in && !explicitSignIn) throw new Error('Cannot sign out without signing in first.');
                    let openIdx = findLastOpenIndex(existingChecks);
                    if (openIdx === -1) {
                        const hasOrphanSignIn = (existing.sign_in || explicitSignIn) && !existing.sign_out;
                        if (hasOrphanSignIn) {
                            existingChecks.push({ check_in: existing.sign_in || explicitSignIn });
                            openIdx = existingChecks.length - 1;
                        }
                    }
                    if (openIdx !== -1) existingChecks[openIdx].check_out = act.time;
                    explicitSignOut = act.time;
                }
            }

            // dedupe
            const deduped = [];
            const seen = new Set();
            for (const e of existingChecks) {
                const key = `${e.check_in || ''}__${e.check_out || ''}`;
                if (!seen.has(key)) {
                    deduped.push(e);
                    seen.add(key);
                }
            }

            const calc = computeDurationAndSigns(deduped, existing.date, userTz);

            const formattedExplicitSignIn = explicitSignIn
                ? formatTimeHHMMSS(parseToDate(existing.date, explicitSignIn, userTz), userTz)
                : null;
            const formattedExplicitSignOut = explicitSignOut
                ? formatTimeHHMMSS(parseToDate(existing.date, explicitSignOut, userTz), userTz)
                : null;

            // pass array to model setter. Model will stringify for LONGTEXT DB.
            const updatePayload = {
                check_time: deduped.length ? deduped : null,
                duration_hours: calc.duration_hours,
                sign_in: formattedExplicitSignIn ?? existing.sign_in ?? calc.sign_in ?? null,
                sign_out: formattedExplicitSignOut ?? null,

                updated_by: user?.id || null, // changed to snake_case
            };

            await existing.update(updatePayload, updateTransaction ? { transaction: updateTransaction } : undefined);

            await activityLogService.record({
                entity_type: 'attendance',
                entity_id: existing.id,
                action: data.action || 'updated',
                actor: user,
                changes: {
                    date: existing.date,
                    sign_in: updatePayload.sign_in,
                    sign_out: updatePayload.sign_out,
                    duration_hours: updatePayload.duration_hours,
                },
                transaction: updateTransaction,
            });

            if (updateTransaction) await updateTransaction.commit();

            const fresh = await Attendance.findByPk(existing.id, {
                include: [{ model: Employee, as: 'employee', attributes: ['id', 'name', 'email', 'phone', 'position', 'department'] }],
            });

            // --- Send sign-out email to super admins (non-blocking) ---
            // Trigger only if the update included a sign_out (explicitSignOut or updatePayload.sign_out now present)
            const signOutHappened = explicitSignOut || (updatePayload.sign_out && updatePayload.sign_out !== null);
            if (signOutHappened) {
                (async () => {
                    try {
                        // Support either a single email string or a list from env / DB
                        const superAdminEmails = Array.isArray(process.env.SUPER_ADMIN_EMAILS)
                            ? process.env.SUPER_ADMIN_EMAILS
                            : (process.env.SUPER_ADMIN_EMAILS || 'atelierhub.official@gmail.com').split(',').map(s => s.trim()).filter(Boolean);

                        if (!superAdminEmails.length) {
                            console.warn('No super-admin emails configured/found. Skipping sign-out report email.');
                            return;
                        }

                        // --- Fetch today's tasks assigned to this employee (outside transaction, use fresh data)
                        const dateStr = existing.date; // YYYY-MM-DD
                        const taskScope = await getEmployeeTaskScope(existing.employee_id);
                        const todayTasks = await Task.findAll({
                            where: {
                                ...taskScope,
                                [Op.and]: [
                                    Attendance.sequelize.where(
                                        Attendance.sequelize.fn('DATE', Attendance.sequelize.col('due_date_and_time')),
                                        dateStr
                                    ),
                                ],
                            },
                            attributes: [ 'title', 'status', 'total_hours', 'timetaken', 'notes', 'due_date_and_time'],
                        });

                        // Aggregate totals
                        const totalTasks = todayTasks.length;
                        const pendingTasksArr = todayTasks.filter(t => String(t.status).toLowerCase() !== 'completed');
                        const pendingCount = pendingTasksArr.length;
                        const sumTotalHours = todayTasks.reduce((s, t) => s + (parseFloat(t.total_hours) || 0), 0);

                        // Build HTML rows for tasks
                        const tasksRowsHtml = (todayTasks.length ? todayTasks.map(t => {
                            const due = t.due_date_and_time ? dayjs(t.due_date_and_time).tz(userTz).format('YYYY-MM-DD HH:mm') : '-';
                            const timetaken = t.timetaken ?? '-';
                            const totalH = (t.total_hours != null) ? t.total_hours : '-';
                            const notes = t.notes ? (String(t.notes).length > 100 ? String(t.notes).slice(0, 100) + '...' : String(t.notes)) : '-';
                            return `<tr>
                                <td style="padding:6px;border:1px solid #ddd">${t.title}</td>
                                <td style="padding:6px;border:1px solid #ddd">${t.status || '-'}</td>
                                <td style="padding:6px;border:1px solid #ddd">${due}</td>
                                <td style="padding:6px;border:1px solid #ddd">${timetaken}</td
                                <td style="padding:6px;border:1px solid #ddd">${notes}</td>
                            </tr>`;
                        }).join('') : `<tr><td style="padding:6px;border:1px solid #ddd" colspan="7">No tasks for today</td></tr>`) ;

                        // build HTML report
                        const employeeInfo = fresh.employee || emp;
                        const clientUrl = process.env.CLIENT_URL || '';
                        const html = `
                            <div style="font-family: Arial, Helvetica, sans-serif; max-width:800px;">
                              <h3>Attendance Sign-out Report</h3>
                              <p><strong>Employee:</strong> ${employeeInfo.name || ''} (${employeeInfo.email || ''})</p>
                              <p><strong>Date:</strong> ${existing.date}</p>
                              <p>
                                <strong>Sign in (first):</strong> ${updatePayload.sign_in || calc.sign_in || '-'}<br/>
                                <strong>Sign out (last):</strong> ${updatePayload.sign_out || explicitSignOut || calc.sign_out || '-'}<br/>
                                <strong>Attendance Duration (hours):</strong> ${calc.duration_hours ?? 0}
                              </p>

                              <h4>Check sessions</h4>
                              <table style="border-collapse:collapse;width:100%;max-width:700px;margin-bottom:12px">
                                <thead>
                                  <tr>
                                    <th style="padding:6px;border:1px solid #ddd;text-align:left">Check In</th>
                                    <th style="padding:6px;border:1px solid #ddd;text-align:left">Check Out</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  ${(Array.isArray(deduped) && deduped.length) ? deduped.map(r => `<tr><td style="padding:6px;border:1px solid #ddd">${r.check_in || '-'}</td><td style="padding:6px;border:1px solid #ddd">${r.check_out || '-'}</td></tr>`).join('') : `<tr><td style="padding:6px;border:1px solid #ddd" colspan="2">No sessions recorded</td></tr>`}
                                </tbody>
                              </table>

                              <h3>Today's Tasks Summary</h3>
                              <p>
                                <strong>Total tasks due today:</strong> ${totalTasks} &nbsp; | &nbsp;
                                <strong>Pending:</strong> ${pendingCount} &nbsp; | &nbsp;
                                <strong>Sum of total_hours:</strong> ${sumTotalHours}
                              </p>

                              <table style="border-collapse:collapse;width:100%;max-width:800px;margin-top:8px">
                                <thead>
                                  <tr>
                                    <th style="padding:6px;border:1px solid #ddd;text-align:left">Title</th>
                                    <th style="padding:6px;border:1px solid #ddd;text-align:left">Status</th>
                                    <th style="padding:6px;border:1px solid #ddd;text-align:left">Due</th>
                                    <th style="padding:6px;border:1px solid #ddd;text-align:left">Time Taken</th>
                                    <th style="padding:6px;border:1px solid #ddd;text-align:left">Notes</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  ${tasksRowsHtml}
                                </tbody>
                              </table>

                              ${clientUrl ? `<p><a href="${clientUrl}/attendance/${fresh.id}">Open attendance record</a></p>` : ''}
                              <p>Regards,<br/>${process.env.APP_NAME || 'Attendance System'}</p>
                            </div>
                        `;

                        await transporter.sendMail({
                            from: `"${process.env.APP_NAME || 'App'}" <${VERIFIED_SENDER}>`,
                            to: superAdminEmails.join(','),
                            subject: `Sign-out report: ${employeeInfo.name || employeeInfo.email} — ${existing.date}`,
                            html,
                        });

                        console.log(`📨 Attendance sign-out emails sent to ${superAdminEmails.join(',')}`);
                    } catch (mailErr) {
                        console.error('❌ Failed to send sign-out email:', mailErr?.message || mailErr);
                    }
                })();
            }

            return fresh;
        } catch (innerErr) {
            if (updateTransaction) {
                try {
                    await updateTransaction.rollback();
                } catch (rbErr) {
                    console.error('rollback failed:', rbErr);
                }
            }
            throw innerErr;
        }
    } catch (err) {
        console.error('❌ Error creating/appending attendance:', err.message);
        throw err;
    }
},

    /* other methods unchanged but they will now benefit from the model getter */
    async getAll(options = {}) {
        try {
            const {
                employee_id,
                from_date,
                to_date,
                is_active,
                search,
            } = options;

            const { page, limit, offset, sort_by, sort_order } = parsePaginationAndSort(options, {
                allowedSortFields: ATTENDANCE_SORT_FIELDS,
                defaultSortBy: 'date',
                defaultSortOrder: 'DESC',
                defaultLimit: 20,
                maxLimit: 100,
            });

            const where = {};
            if (employee_id) where.employee_id = employee_id;
            if (typeof is_active !== 'undefined') where.is_active = is_active;
            if (from_date && to_date) {
                where.date = { [Op.between]: [from_date, to_date] };
            } else if (from_date) {
                where.date = { [Op.gte]: from_date };
            } else if (to_date) {
                where.date = { [Op.lte]: to_date };
            }

            const include = [
                {
                    model: Employee,
                    as: 'employee',
                    attributes: ['id', 'name', 'email', 'phone', 'position', 'department'],
                },
            ];

            if (search) {
                const { count, rows } = await Attendance.findAndCountAll({
                    where,
                    include: [
                        {
                            model: Employee,
                            as: 'employee',
                            where: {
                                [Op.or]: [
                                    { name: { [Op.like]: `%${search}%` } },
                                    { email: { [Op.like]: `%${search}%` } },
                                    { phone: { [Op.like]: `%${search}%` } },
                                ],
                            },
                            attributes: ['id', 'name', 'email', 'phone', 'position', 'department'],
                        },
                    ],
                    limit,
                    offset,
                    order: [[sort_by, sort_order]],
                });
                return {
                    total: count,
                    currentPage: page,
                    totalPages: Math.ceil(count / limit),
                    data: rows,
                };
            }

            const { count, rows } = await Attendance.findAndCountAll({
                where,
                include,
                limit,
                offset,
                order: [[sort_by, sort_order]],
            });

            return {
                total: count,
                currentPage: page,
                totalPages: Math.ceil(count / limit),
                data: rows,
            };
        } catch (err) {
            console.error('❌ Error fetching attendances:', err.message);
            throw err;
        }
    },

    async getById(id) {
        const att = await Attendance.findByPk(id, {
            include: [
                {
                    as: 'employee',
                    model: Employee,
                    attributes: ['id', 'name', 'email', 'phone', 'position', 'department'],
                },
            ],
        });
        if (!att) throw new Error('Attendance not found');
        return att;
    },

    async update(id, data, user) {
        try {
            const att = await Attendance.findByPk(id);
            if (!att) throw new Error('Attendance not found');

            const incomingChecks = Array.isArray(data.check_time) ? data.check_time : undefined;
            const storedChecks = Array.isArray(att.check_time) ? [...att.check_time] : [];
            const checkTimes = incomingChecks ? incomingChecks : storedChecks;
            const dateStr = data.date || att.date;
            const calc = computeDurationAndSigns(checkTimes, dateStr);

            const updated = await att.update({
                ...data,
                check_time: checkTimes.length ? checkTimes : null,
                duration_hours: calc.duration_hours,
                sign_in: data.sign_in || att.sign_in,
                sign_out: data.sign_out || att.sign_out,
                updated_by: user?.id || null,
            });

            return updated;
        } catch (err) {
            console.error('❌ Error updating attendance:', err.message);
            throw err;
        }
    },

    async delete(id, user, hardDelete = false) {
        try {
            const att = await Attendance.findByPk(id);
            if (!att) throw new Error('Attendance not found');
            if (hardDelete) {
                await att.destroy({ force: true });
                return { message: 'Attendance permanently deleted' };
            }
            await att.destroy();
            return { message: 'Attendance deleted (soft)' };
        } catch (err) {
            console.error('❌ Error deleting attendance:', err.message);
            throw err;
        }
    },

    async restore(id, user) {
        try {
            const att = await Attendance.findOne({ where: { id }, paranoid: false });
            if (!att) throw new Error('Attendance not found');
            await att.restore();
            return { message: 'Attendance restored successfully' };
        } catch (err) {
            console.error('❌ Error restoring attendance:', err.message);
            throw err;
        }
    },

    async getByEmployee(employeeId, options = {}) {
        try {
            const { page = 1, limit = 30, from_date, to_date } = options;
            const where = { employee_id: employeeId };
            if (from_date && to_date) where.date = { [Op.between]: [from_date, to_date] };
            else if (from_date) where.date = { [Op.gte]: from_date };
            else if (to_date) where.date = { [Op.lte]: to_date };

            const offset = (page - 1) * limit;
            const { count, rows } = await Attendance.findAndCountAll({
                where,
                limit: Number(limit),
                offset,
                order: [['date', 'DESC']],
            });

            return {
                total: count,
                currentPage: page,
                totalPages: Math.ceil(count / limit),
                data: rows,
            };
        } catch (err) {
            console.error('❌ Error fetching employee attendances:', err.message);
            throw err;
        }
    },

    async getTodayEmployeeAttendance(employeeEmail) {
        try {
            const employeeId = await Employee.findOne({ where: { email: employeeEmail } });
            if (!employeeId) return null;
            const userTz = await resolveUserTimezone(employeeEmail);
            let todayStr;
            try {
                todayStr = dayjs().tz(userTz).format('YYYY-MM-DD');
            } catch {
                todayStr = dayjs().utc().format('YYYY-MM-DD');
            }
            const att = await Attendance.findOne({
                where: { employee_id: employeeId.id, date: todayStr },
                include: [
                    {
                        model: Employee,
                        attributes: ['id', 'name', 'email', 'phone', 'position', 'department'],
                        as: 'employee',
                    },
                ],
            });
            return att;
        } catch (err) {
            console.error('❌ Error fetching today\'s attendance:', err.message);
            throw err;
        }
    },

    async getEmployeeByEmail(employeeEmail) {
        try {
            const emp = await Employee.findOne({ where: { email: employeeEmail } });
            return emp;
        } catch (err) {
            console.error('❌ Error fetching employee by email:', err.message);
            throw err;
        }
    },
};

export default attendanceService;
