# Prompt: Application UI Redesign and Feature Improvements

Implement the following changes to the application, combining all requirements into one cohesive update. Preserve existing functionality unless explicitly stated otherwise.

## 1. Screen Organization and Navigation

1. Create a new **Home** screen and make it the application's default landing page.
2. Rename the current main screen to **Protein**.
3. Add a new **DNA/RNA** screen and place it above Protein in the navigation.
4. Organize the screens in this order:
   - Home
   - DNA/RNA
   - Protein
   - Other existing screens
   - Settings

## 2. Home Screen

Create an informative landing page that explains:

- What the application does.
- Its main capabilities and available analyses.
- How to use the application, including the basic workflow from entering a sequence to obtaining analysis results.
- How DNA/RNA translation can be used to generate an amino acid sequence for protein analysis.

The Home screen should contain multiple visually distinct information boxes or sections, including an additional explanatory box with relevant information about the application's features and workflow.

Include buttons or links that navigate directly to the relevant screens or sections of the application (for example, DNA/RNA translation and Protein analysis).

Improve the layout and spacing. The current layout is too dense. Use the spacing, padding, and general visual organization of the Analysis data section as the standard for all tabs and screens. Ensure consistent spacing, readability, and visual hierarchy throughout the application.

## 3. DNA/RNA Screen

Create a dedicated DNA/RNA screen with the following functionality:

- Allow users to enter a DNA or RNA sequence manually.
- Allow users to load a DNA/RNA sequence from a file.
- Translate the sequence into all six reading frames.
- Display the resulting six amino acid sequences, allowing users to inspect and select one.
- Allow users to choose which reading frame to use for subsequent protein analysis.
- When a frame is selected, automatically transfer its amino acid sequence into the sequence text editor on the Protein screen.
- Automatically initiate protein analysis using the transferred sequence.

**Long sequence handling:**

When an amino acid sequence is too long to be displayed properly in its reading-frame panel, provide a button within each frame to open a small dialog or text window displaying the complete sequence.

The dialog should make long sequences easy to read and inspect without being constrained by the frame's available space.

## 4. Settings Redesign

Reorganize the Settings screen to make it easier to navigate and maintain.

### 4.1 Settings Categories

Divide settings into distinct tabs, with each tab dedicated to a specific group of settings.

Where a category contains many settings, divide it into logical subgroups that can be expanded and collapsed.

Keep the organization intuitive and avoid unnecessarily complicated nesting.

### 4.2 Button Borders

Rename the existing **Distinct Button Colors** setting/category.

Its responsibility should be limited to controlling whether buttons have visible borders. Remove its responsibility for controlling distinct button colors.

### 4.3 Themes and Appearance

Introduce a dedicated theme customization system.

Allow users to:

- Choose colors for the application's different UI elements using color pickers.
- Create custom themes.
- Give custom themes a name.
- Save custom themes.
- Load themes from JSON files.
- Load themes by pasting JSON text.
- View and edit the JSON representation of a theme.
- Select and apply loaded custom themes.

### 4.4 Theme Files and Theme Selector

Create a dedicated folder for custom theme JSON files.

The theme selector should include:

**Built-in themes:**

- Dark
- White

**Custom themes:**

- Load custom themes from the theme folder.
- Include three additional JSON theme files with the application.
- Make all three themes appear in the theme selector.

Visually separate the built-in themes from custom themes using a horizontal divider.

Only Dark and White should be hardcoded/built-in themes. The additional three themes must be JSON files in the theme folder.

Theme management should update dynamically:

- Adding a theme file should make the theme appear in the selector.
- Deleting a theme file should remove it from the selector.
- Changes to existing theme files should be reflected in the selector and when the theme is loaded.
- Applying or selecting a theme should update the application's appearance accordingly.

Ensure that selecting a theme from the theme list also updates the JSON text editor to display that theme's actual JSON content.

Importing a theme should actually save/add the JSON file to the theme folder, not merely load its contents temporarily.

### 4.4 Reset Settings

Add a **Reset All Settings** button.

When clicked, it should reset all application settings to their default values.

Important:

- Resetting settings must not automatically save or overwrite custom themes.
- Custom theme files must remain intact.
- Style the Reset All Settings button similarly to the Cancel button in the Settings dialog, rather than making it look like a prominent destructive primary action.

## 5. Dialog Behavior and Layout

Apply the following behavior consistently to all dialogs throughout the application.

### 5.1 Dialog Resizing

When resizing dialog content, such as the JSON text editor in Load Theme, never allow any component to become wider than the dialog itself.

- Resizing should be vertical only.
- If horizontal space is available, components should use it before requiring vertical scrolling or resizing.
- Limit vertical resizing to a reasonable maximum.
- Prevent horizontal overflow and unwanted horizontal scrollbars.

### 5.2 Persistent Bottom Action Bar

The bottom action bar of every dialog must always remain visible and must never be part of the scrollable content.

This applies to buttons such as:

- Cancel
- Save
- Reset
- Apply
- Other dialog actions

Only the main dialog content should scroll. The bottom action bar should remain fixed at the bottom of the dialog.

### 5.3 Closing Dialogs by Clicking Outside

Allow users to close dialogs by clicking outside their boundaries.

Behavior must depend on whether the dialog contains unsaved changes:

- **No unsaved changes:** Close the dialog immediately.
- **Unsaved changes:** Display a small confirmation dialog asking whether the user wants to discard the changes or stay in the current dialog.

The confirmation dialog should offer clear options:

- Discard changes and close.
- Stay and continue editing.

Apply this behavior consistently to all dialogs that contain editable settings or data.

For example, the DNA/RNA reading-frame sequence dialog should close immediately when clicking outside if it has no unsaved changes.

The Settings dialog should ask for confirmation before closing if the user has made changes that have not been saved.

Ensure that the confirmation dialog itself behaves correctly and does not accidentally close the underlying dialog.

## 6. General Requirements

- Preserve all existing application functionality.
- Keep the UI consistent across all screens and dialogs.
- Use the existing Analysis data section's spacing and visual organization as the reference for all tabs.
- Ensure the new Home, DNA/RNA, Protein, and Settings screens integrate naturally into the existing application.
- Avoid duplicated logic where shared components or reusable functions would be more appropriate.
- Ensure that all new features work together, particularly DNA/RNA translation, sequence transfer, and automatic protein analysis.
- Test navigation, theme loading and saving, dynamic theme updates, dialog behavior, and settings reset functionality.
- Do not implement features as visual placeholders: all buttons, controls, imports, exports, and navigation links must work as intended.