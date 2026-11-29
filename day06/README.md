# Day 06 — Protein Analysis Studio

Protein Analysis Studio has a PySide6 desktop interface and a Flask web interface. Both use the same Python analysis logic.

## What changed

This assignment adds DNA/RNA translation, a redesigned Settings screen, and a new Home page.

The **DNA / RNA translation** feature accepts a nucleotide sequence and translates it into all six reading frames. The resulting frames can be viewed and selected. Selecting a frame transfers its amino acid sequence to Protein analysis for further analysis.

The **Settings** screen has been redesigned and organized into separate tabs for different types of settings. A third tab, **Themes**, has been added. It allows users to customize application colors, preview changes immediately, save custom themes, and import themes from JSON files. These changes address feedback that some buttons were difficult to distinguish from the background.

A new **Home** page is now the first screen users see when opening the application. It provides a paragraph explaining the program and two buttons that direct users to the relevant application screens. This addresses feedback that the application previously opened directly into the program without first explaining its purpose or available features.

## Install dependencies

All desktop and web dependencies are in one file:

```powershell
python -m pip install -r requirements.txt
```

## Start the app

From the `day06` folder, run either interface:

```powershell
python run_app.py
```

```powershell
python run_web.py
```

## Using the application

Start at **Home** for an introduction to the program and shortcuts to its main screens.

**DNA / RNA** accepts nucleotide sequences and displays their six translated reading frames. Select a frame to transfer its amino acid sequence to Protein analysis.

**Protein analysis** provides the existing protein sequence and structure analysis features.

In **Settings**, use the separate tabs to configure application preferences and customize the appearance. The **Themes** tab provides color pickers with immediate previews, as well as options to save custom themes and import them from JSON files. Saved themes are stored in the shared theme folder and can be selected from the theme list.

## Testing

No automated tests have been added for the new DNA/RNA translation and frame-selection functionality, the redesigned Settings tabs and theme management, or the Home page. Tests covering these new features and their expected behavior should be added to the test suite.

## AI Assistance

ChatGPT was used to develop a comprehensive document describing all requested changes, features, UI improvements, and general implementation requirements.

This document was then provided to the GitHub AI assistant in Visual Studio Code, which was used to implement the changes in the application.

Only a small number of short follow-up prompts were needed to refine the implementation and address minor issues in the final product.

Document is added in "Day06 AI Assistance.md"