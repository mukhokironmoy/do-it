# Personal Productivity Dashboard

The owner organizes work in queues and uses a daily checklist to decide what to do next.

## Language

### Work

**Board**:
An area of responsibility containing ordered **Lists**.

**List**:
An ordered queue of **Tasks** on one **Board**.

**Regular List**:
A **List** that takes turns with other eligible lists in **Horizontal Rotation**.

**Daily List**:
A **List** considered every day for **Mandatory Daily Tasks** and **Rotational Tasks**.

**Task**:
The shared definition of an activity across all views. A card is its visual representation.
_Avoid_: Card as a separate unit of work

**Ordinary Task**:
One-off work that leaves the active queue on completion.

**Mandatory Daily Task**:
A recurring **Task** due once each calendar day, independent of **Block** capacity.
_Avoid_: Daily Tasks, which names the checklist view

**Rotational Task**:
A recurring **Task** in a **Daily List** whose turn comes around again through **Vertical Rotation**.

**Task Occurrence**:
One instance of a recurring **Task** with its own checklist progress. A **Mandatory Daily Task** has a fresh occurrence each day, while an unfinished **Rotational Task** keeps its occurrence across dates.

**Rotation Cycle**:
One pass through the **Rotational Tasks** of a **Daily List**, complete when each has been completed once.

**Rotational Allowance**:
The daily maximum number of automatic rotational selections from one **Daily List** across all compatible **Blocks**.

**Cycle Boundary Setting**:
A **Daily List** preference for whether selection stops at the end of a **Rotation Cycle** or wraps into the next cycle to fill the remaining **Rotational Allowance**.

**Completion Record**:
Evidence of a completed **Ordinary Task** or **Task Occurrence**, including its title, origin and completion time.

**Habit**:
Tracking attached to a **List** using its allocations and **Completion Records**.

### Planning

**Block Category**:
A reusable grouping that connects eligible **Lists** to compatible **Blocks**.

**Block**:
An ordered group of checklist entries with an automatic workload target. Optional times provide context only.

**Automatic Workload Target (N)**:
The number of ordinary and rotational assignments a **Block** aims to receive automatically for the day. Completed and postponed assignments still count, while **Mandatory Daily Tasks** and extra manual additions are outside the target.

**Day Template**:
A reusable arrangement of **Blocks**, their workload targets and contributing list order.

**Daily Plan**:
The saved allocation of work to **Blocks** for one local date, including manual changes.

**Horizontal Rotation**:
The circular order in which **Regular Lists** contribute work across compatible **Blocks** and dates. Progress belongs to the **Block Category** and carries across **Day Templates**.

**Vertical Rotation**:
The repeating order of **Rotational Tasks** within one **Daily List**. Completion advances the rotation.

**Postponed Task**:
Pending work explicitly excluded from automatic allocation for the rest of today, with priority in its queue when eligible again.

**Skipped Occurrence**:
An incomplete **Task Occurrence** of a **Mandatory Daily Task** explicitly set aside for its date. It carries no work into tomorrow.

**Scheduled Commitment**:
An **Ordinary Task** with a required execution window.

**Missed Commitment**:
An unfinished **Scheduled Commitment** whose scheduled date has passed. It is overdue only if its **Deadline** has also passed.

**Deadline**:
The date and optional time by which an **Ordinary Task** should be complete.

**Reminder**:
An independently configured alert for a **Task** or **Task Occurrence**.
