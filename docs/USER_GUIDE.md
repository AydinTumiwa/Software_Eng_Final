# User guide

How to use the AI Lab Booking System, for every kind of user. To try it, run the system (see the [README](../README.md)) and sign in with a sample account; every sample account's password is `Password123`.

## 1. Who does what

| You are | You use the system to | Sample account |
| ------- | --------------------- | -------------- |
| **Student** | Book a backup VM (for example for your final year project) for up to 21 days, wait in the queue when none is free, end a booking early | kevin.tan@univ.test |
| **Lecturer** | Book VMs for the courses you teach; book a backup VM for yourself | andi.wijaya@univ.test |
| **Lab Assistant** | Receive every request by email, configure VMs and mark them ready, purge them after use, manage the VM list, read reports and the email log | budi.lab@univ.test |
| **Academic Registry** | Keep the academic schedule, book VMs for any lecturer's course, reject or cancel bookings, read reports | registry@univ.test |
| **Administrator** | Register accounts, reset passwords, deactivate users; everything a lab assistant and the registry can do | admin@univ.test |

## 2. Signing in

1. Open the website and enter your university email and password, then **Sign in**. (In demo mode, the buttons under the form sign in as a sample account.)
2. **First sign-in:** the administrator emailed you a temporary password. You must choose a new one before anything else opens. A password needs at least 8 characters, including a letter and a number.
3. **Forgot your password?** On the sign-in page choose **Forgot password?**, enter your email, and open the link that arrives. It works once, for 30 minutes, and signs you in after you choose a new password. The page says the same thing whether or not the email has an account, so check your spam folder if nothing arrives. If the AI assistant is switched on, you can also ask it questions on that page; it can offer to send the link, but it never sees your password.
4. You stay signed in for 8 hours. Use the menu to sign out on shared computers.
5. To change your password at any time: **Profile & password** → **Change password**.

## 3. The screen

- **Menu** (left on a computer, bottom bar on a phone): shows only the pages your role can use.
- **Bell:** notifications, for example "system ready" or "a backup VM is now assigned to you". **Mark all read** clears them.
- **Theme button:** light or dark mode.
- **Dashboard:** your active, upcoming and queued bookings. Staff also see open lab tasks, VMs to purge, the queue length, VMs in use, and charts of bookings by category and status.

## 4. Pages by role

| Page | Student | Lecturer | Lab Assistant | Academic Registry | Admin |
| ---- | :-----: | :------: | :-----------: | :---------------: | :---: |
| Dashboard, My bookings, Backup queue, Academic schedule, Lab resources, Profile | ✓ | ✓ | ✓ | ✓ | ✓ |
| New booking | ✓ (backup) | ✓ (teaching, backup) | | ✓ (teaching) | ✓ (teaching) |
| Lab tasks | | | ✓ | | ✓ |
| All bookings, Reports | | | ✓ | ✓ | ✓ |
| Users | | | | | ✓ |
| Email log | | | ✓ | | ✓ |

## 5. Booking a backup VM (students)

1. Open **New booking** and choose **Backup reservation**.
2. **Details:** write the purpose (for example "Final year project – model training data") and any notes.
3. **Requirements:** choose the CPU cores, memory and storage you need, and tick the software to install. Only VMs at least this big can be given to you.
4. **Dates & VM:** on the calendar, click your first day, then your last day. Days more than 21 days after the first are greyed out. The page lists backup VMs free for those dates; pick one or let the system choose the smallest that fits.
5. **Review** and submit.

What happens next:

- **A VM was free:** the booking is *Awaiting lab assistant*. The lab assistants are emailed your dates and requirements. You get an email when it is *System ready*. It becomes *In use* on your start date.
- **No VM was free:** the booking is *In queue*. **Backup queue** shows your place. When a VM frees up, the first request that fits gets it, and you are emailed. If your start date has passed by then, the booking starts that day and keeps its length.
- **3 days before the end** you get an email reminding you to back up your data.
- **After the end date** the VM is wiped and reconfigured (*Purging*, 2 days) and then *Completed*. Your data on it is gone.

You can leave the form halfway (for example to check the schedule): your unfinished booking is kept in that browser tab until you submit it, choose **Start over**, sign out, or close the tab.

## 6. Booking VMs for a course (lecturers, Academic Registry)

1. Open **Academic schedule**, find the course, and choose **Book VM** (or open **New booking** → **Teaching reservation** and pick the course). Lecturers can only book their own courses; the Academic Registry and the administrator can book any course, and the lecturer is emailed.
2. The course's dates, class time and program (IE, CS or IS) are filled in. A teaching booking can last up to 140 days.
3. State the CPU, memory, storage and software the class needs, pick dates, choose a free VM or let the system choose, and submit.
4. If no VM in the program meets the requirements for those dates, the request is refused — try other dates or smaller requirements. Teaching requests are never queued.

The VM is held for the whole date range, not just class hours.

## 7. Following and changing a booking

- **My bookings** lists your bookings; click one to see its details, requirements, the VM, and a timeline of every change and who made it.
- **Cancel booking:** while it is queued, awaiting the lab assistant, being configured or ready.
- **End booking early:** while it is in use, if you no longer need it. You can add a reason. The booking ends today and goes to *Purging*, so the VM is still wiped before anyone else gets it; the lab assistants are emailed.
- A booking not set up by its end date is cancelled automatically, and you are emailed.

| Status | Meaning |
| ------ | ------- |
| In queue | Waiting for a backup VM to become free |
| Awaiting lab assistant | Lab assistants have been emailed the request |
| Being configured | A lab assistant is setting up the VM |
| System ready | Ready; available from the start date |
| In use | The booking period is running |
| Purging | Ended; the VM is wiped and reconfigured (2 days) |
| Completed | Finished |
| Rejected | Turned down; the reason is shown |
| Cancelled | Cancelled by you, staff, or automatically |

## 8. Lab assistants

1. Every new request is emailed to you and appears in **Lab tasks**.
2. **Start configuring** when you begin setting up the VM, install the listed software, then **Mark system ready**. The user is emailed.
3. **Reject** if the request cannot be met; a reason is required and is sent to the user.
4. When a booking ends you are emailed to purge the VM. Wipe and reconfigure it, then click **Purge & reconfigure done**. The VM cannot be booked for 2 days after any booking ends, which is your time to do this.
5. **Lab resources:** **Add VM** or **Edit** a VM's category, CPU, memory, storage, operating system, installed software and notes. Set the status to *maintenance* or *retired* to stop new bookings. A VM that has bookings cannot be deleted — retire it instead. Before retiring a VM, check it has no current or upcoming bookings (the system does not warn you yet).
6. **Email log:** every email the system sent, with its status (*sent*, *failed* with the error, or *logged* when no mail server is set). Temporary passwords and reset links are hidden here.

## 9. Academic Registry

- **Academic schedule:** **Add course** with its code, name, program, lecturer, semester, class day and time, and first and last class date. Edit or delete courses (a course with bookings cannot be deleted).
- Book VMs for any lecturer's course (section 6).
- **All bookings:** every booking; search by person, VM, course or booking number, and filter by status and type. Open a booking to reject or cancel it.

## 10. Reports (Lab Assistant, Academic Registry, Administrator)

Open **Reports** and choose a month. It shows the requests made, VM-days booked, utilisation (VM-days booked ÷ VMs × days in the month), the most booked VM, the most requested category, usage per VM and per category, VMs in use each day, and the last 6 months' trend.

- **Download CSV** opens in Excel.
- **Export PDF** downloads an A4 report to save, share or print. Printing the page from the browser also works; the menu and buttons are hidden on paper.

## 11. Administrator

- **Users → Register user:** name, email, role, program and student ID. A temporary password is generated, emailed to the user, and shown to you **once** — note it if the email may not arrive. The user must change it at first sign-in.
- **Reset a password:** gives the user a new temporary password (emailed and shown once).
- **Deactivate:** the user is signed out at once and cannot sign in again until reactivated. You cannot deactivate your own account or change your own role.
- Search by name, email, student ID or role.

## 12. Problems

| Problem | What to do |
| ------- | ---------- |
| "Too many sign-in attempts" | Wait 15 minutes. |
| "Please change your temporary password first" | Choose a new password on the page shown. |
| Reset email doesn't arrive | Check spam; make sure it is the email the administrator registered; ask for a new link (the newest replaces older ones); or ask the administrator to reset it. |
| "No virtual machine in this category meets the requirements" | Pick other dates or lower the requirements, or ask a lab assistant to add a VM. |
| "That VM is already booked for those dates" | Someone booked it moments before you; choose another VM or dates. |
| Booking stuck *In queue* | Every backup VM is taken for your dates; see your place on **Backup queue**. |
| A page you expect is missing from the menu | Your role does not have it (section 4). |
