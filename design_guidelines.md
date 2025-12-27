# Design Guidelines: Quiz Study Application

## Design Approach
**Selected Framework:** Design System Approach drawing from Material Design and Linear's clean aesthetic  
**Rationale:** Education/productivity tool requiring clarity, consistency, and efficient data visualization. Function and usability are paramount for learning effectiveness.

**Key Principles:**
- Information hierarchy that guides learning flow
- Clean, distraction-free study environment
- Clear feedback mechanisms for answers
- Data visualization that motivates progress

---

## Typography System

**Font Stack:** Inter via Google Fonts CDN
- **Headings:** font-semibold to font-bold
  - H1: text-3xl md:text-4xl (page titles)
  - H2: text-2xl md:text-3xl (section headers)
  - H3: text-xl md:text-2xl (subject names, question numbers)
- **Body Text:** font-normal
  - Large: text-lg (questions, explanations)
  - Base: text-base (answer choices, descriptions)
  - Small: text-sm (metadata, timestamps)
- **UI Elements:** font-medium text-sm (buttons, labels)

---

## Layout System

**Spacing Scale:** Tailwind units of 2, 4, 6, 8, 12, 16
- Component padding: p-4 to p-6
- Section spacing: mb-8 to mb-12
- Card gaps: gap-4 to gap-6
- Page margins: px-4 md:px-8 lg:px-12

**Container Strategy:**
- Auth pages: max-w-md mx-auto (centered login/register)
- Dashboard: max-w-7xl mx-auto (full-width app)
- Content areas: max-w-4xl (question display, explanations)
- Sidebars: w-64 fixed (subject navigation)

---

## Component Library

### Authentication
- **Login/Register Cards:** Centered card with rounded-xl, p-8, shadow-lg
- **Input Fields:** Full-width with border, rounded-lg, p-3, focus states with ring
- **Submit Buttons:** w-full, rounded-lg, py-3, font-medium

### Dashboard Layout
- **Sidebar Navigation:** Fixed left sidebar (w-64) with subject list, rounded-lg items with hover states
- **Main Content:** ml-64 layout with header and content sections
- **Header Bar:** Sticky top with user info, logout, breadcrumbs

### Subject Selection
- **Subject Cards:** Grid layout (grid-cols-1 md:grid-cols-2 lg:grid-cols-3), rounded-xl cards with p-6
- **Add Subject Button:** Prominent "+ Add Subject" card with dashed border
- **Card Content:** Icon area, subject name (text-xl font-semibold), question count, progress indicator

### Question Interface
- **Question Card:** Large card (max-w-4xl) with generous padding (p-8)
- **Question Number:** Small badge indicator (top-right)
- **Question Text:** text-2xl font-semibold, mb-6
- **Answer Choices:** Stack of rounded-lg buttons/cards (p-4), full-width, gap-3
- **Selected State:** Border highlight, subtle background shift
- **Submit Button:** Centered below choices, rounded-lg, px-8 py-3

### Answer Feedback
- **Result Banner:** Full-width alert (rounded-lg, p-4) showing correct/incorrect
- **Explanation Section:** Bordered card below question, rounded-lg, p-6
- **Reference Links:** Icon + underlined link in explanation footer

### Question Management
- **Question List:** Table or card list with edit/delete actions
- **Add/Edit Form:** Modal or dedicated page with:
  - Question text input (textarea)
  - Answer choice inputs (dynamic add/remove)
  - Correct answer selector (radio buttons)
  - Explanation textarea
  - Reference URL input

### Progress Visualization
- **Stats Cards:** Grid of metric cards (grid-cols-2 md:grid-cols-4)
  - Total questions answered
  - Accuracy percentage
  - Current streak
  - Study time
- **Charts:** Chart.js via CDN
  - Progress line chart (questions over time)
  - Category accuracy bar chart
  - Calendar heatmap for study consistency
- **Weak Areas List:** Ordered list with category names and accuracy badges

### History Log
- **Timeline View:** Vertical timeline with date headers
- **History Items:** Card per attempt showing:
  - Question preview (truncated)
  - Result badge (correct/incorrect icon)
  - Timestamp (text-sm)
  - Category tag

---

## Navigation & Flow

**Primary Nav:** Left sidebar with sections: Dashboard, Subjects, Progress, History
**Breadcrumbs:** Subject > Question number navigation
**Back Buttons:** Clear return paths from question view to subject list

---

## Interactive States

- **Hover:** Subtle background shift on cards/buttons
- **Active:** Slight scale or border emphasis
- **Disabled:** Reduced opacity (opacity-50)
- **Loading:** Spinner for data operations
- **Focus:** Ring outline for keyboard navigation

---

## Icons
**Library:** Heroicons via CDN
- Book icon for subjects
- Chart icon for progress
- Clock icon for history
- Check/X icons for correct/incorrect
- Plus icon for add actions
- Pencil/Trash for edit/delete

---

## Responsive Behavior

- **Mobile (< 768px):** Hide sidebar, use hamburger menu, single column layouts, full-width cards
- **Tablet (768-1024px):** Collapsible sidebar, 2-column grids
- **Desktop (> 1024px):** Fixed sidebar, 3-column grids, optimal reading widths