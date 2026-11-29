# Hi, I'm Ron Shaked

This is my main course repository, where i would upload my different assigments!

# Day 01 – Assignment

## Website Setup

I used **Jekyll** to create and test my website locally on my laptop.

After finishing the initial setup, I pushed the website to GitHub using the `master` branch and configured GitHub Pages to use the `master` branch with `/docs` as the publishing folder.

My `docs` folder contains all the files from my local website directory, since I pushed the entire folder to GitHub.

In my particular case, I think I could have published the website using only these three files:

- `_config.yml` – Contains the text and other variables displayed on the website.
- `index.markdown` – Contains the actual webpage structure, styling, and references to the variables defined in `_config.yml`.
- `404.html` – Handles requests to nonexistent URLs.

However, I wanted to keep a backup of all the files, so I uploaded the entire directory. I also haven't tested whether the website works with only those three files.

## Git and `.gitignore`

From my current understanding, if I wanted to push only specific files, I could add the names of the files and folders I wanted to exclude to `.gitignore`.

These files would then be ignored by Git when using commands such as `git add`.

## Ruby Dependencies

Regarding `Gemfile` and `Gemfile.lock`, these are Ruby dependency files used by Jekyll.

They help manage the dependencies required to build the website and maintain consistent dependency versions.

They were created during the initial setup:

1. `bundle init` – Created the `Gemfile`.
2. `bundle install` – Installed the dependencies listed in the `Gemfile` and generated `Gemfile.lock`.

## Website Design and ChatGPT Assistance

I wrote most of `_config.yml` myself (although Jekyll generated an initial template).

The styling in `index.markdown` was also mostly done by me through trial and error.

I used ChatGPT for assistance with two specific parts of the design:

- The animated linear-gradient background.
- The custom scrollbar.

ChatGPT provided the initial code, which I then modified and refined through online research and testing. For example, I adjusted the gradient colors and animation speed and fixed the seamless-repeat issue.

### Prompts used with ChatGPT

**Gradient background:**

> In code form. Animate background as gradient, white on left side, changing colors on right side.

**Custom scrollbar:**

> In code form. I want to style the scroll bar, so it is transparent and the handle is just a floating circle going up and down.

# Day 02 – Assignment

## Python

Installed Python and configured Visual Studio Code to run Python programs.

Created a Python file called `main.py` containing:

```python
print("Hello world")
```

Ran the program successfully and verified that it prints `Hello world` to the screen.

## GitHub

- Created a new GitHub repository for the course assignments.
- Cloned the repository to my local computer.
- Created a `README.md` file describing the repository.
- Created a `day02` folder and added the Python program.
- Pushed the changes to GitHub.

## Issues

Practiced opening and closing of issue on other students repositories.

# Day 03 – Protein Analysis Studio

## Overview

Protein Analysis Studio is a desktop application for analyzing protein and antibody sequences.

It uses computational biology methods to calculate and visualize various protein properties, including:

- Molecular weight and amino acid composition.
- Hydrophobicity.
- Net charge and isoelectric point across different pH values.
- Potential cleavage sites and sequence features.
- Estimated protein half-life and atomic composition.

The application also supports fetching protein structures from the Protein Data Bank (PDB), selecting chains, and analyzing antibody regions.

## Technologies

- **Python** – Scientific calculations and application logic.
- **PySide6** – Desktop application.
- **HTML, CSS, JavaScript** – User interface and visualizations.
- **PDB** – Source of protein structure data.

All calculated biological values are computational estimates, not experimental measurements.

## How to Run

Requires Python 3.10 or newer.

**Windows:**
```powershell
py run_app.py
```

Alternatively, use `python run_app.py`.

**macOS / Linux:**
```bash
python3 run_app.py
```

The launcher automatically checks and installs missing Python dependencies from `requirements.txt`.

## AI-Assisted Development

Visual Studio Code Co-Pilot agent was used to generate the app

Main prompts and tasks included:

- Design a protein analysis application with scientific calculations and visualizations (references to the relevant calculation location and papers was supplied before hand).
- Implement functions for calculating protein properties from amino acid sequences.
- Integrate PDB fetching and protein chain selection.
- Add antibody analysis with separate Fc and Fab regions.
- Develop the desktop interface and help debug and improve the application.

## Git

Git integration in Visual Studio Code was used to manage the project and track changes as part of the assignment.

##Process

The development process was iterative: I started using chat-GPT to organise the wanted app and its strucutre (final app structure, as given to copilot, is included in "App_Design.txt").
After strucutre was given, Co-Pilot suggested to base the app on python, with html web page, styling in CSS and JavaScript for seamless injection of data analyzed and processed in python into the web page.
Following that, app was built feature by feature (copilot was told to "Build features step by step, with approval between each"). Copilot also performed code/app testing without prompting, speeding the entire process even further.

After the app as designedin the "App_Design" file was built, further improvements and features were added. 
For example:
"Add an import button, place it in the side bar above export"
"Remove the native title bar, add a custom circle close button with X to the top right corner, with padding around it"
"Add the graph bar from composition tab into hydrophobicity tab, group the bars by hydrophobic/neutral/hydrophilic. On "Hydrophobicity by residue" graph hover should show a tooltip with residue number, chain, Abb/letter and value"
"Add the graph bar from composition tab into chemistry and charge tab, group the bars by hydrophobic/neutral/hydrophilic. On "Hydrophobicity by residue" graph hover should show a tooltip with residue number, chain, Abb/letter and value"
in hydrophobicity should have add the same bar graph as in composition, but by residue charge. Replace the net charge by ph graph with a residue charge profile, showing the ph of each residue in sequence, with a ph slider allowing to show the charge change. Add axis labels."

Prompting stopped and final result was uploaded when layout and function was deemed good and easy to use.										

# Day 04 – Protein Analysis Studio

## Overview

The project continues the Day 03 assignment. The original desktop application was preserved, and a Flask-based web interface was added. Both interfaces use the same underlying Python business logic.

## How to Run

Requires Python 3.10 or newer.

### Desktop Mode

**Windows:**

```powershell
py run_app.py
```

Alternatively:

```powershell
python run_app.py
```

On Windows, the launcher closes its console after starting the desktop application.

**macOS / Linux:**

```bash
python3 run_app.py
```

The launcher automatically checks for and installs missing Python dependencies from `requirements.txt`.

### Web Mode

Start the Flask web application from the `day04` folder.

The launcher opens `http://127.0.0.1:5000` in the default browser.

The desktop application remains available through `run_app.py`.

### AI-Assisted Development

Github copilot was given these following prompts:

**Adding web mode:**

"look at day04 folder, in addition to the current desktop mode, add a web mode with flask"

**Adjusting web-specific settings:**

"1) When using web mode, from the settings, remove the full screen and start minimized options.

2) When using Ab mode, should do 2 things:
A) Ask player for chain count instead of applying them automatically based on Ab class.
B) Should show the same tabs as for normal proteins: overview, composition, chemistry and charge, sequence features, cleavage."

## Git

Git integration in Visual Studio Code was used to manage the project and track changes throughout the assignment.

## Assignment

This project fulfills the Day 04 assignment by taking the previous implementation, preserving it, and adding a web application that reuses its existing business logic.

The original desktop application remains available, alongside the new Flask-based web interface.

# Day 05 — Protein Analysis Studio

Protein Analysis Studio has a PySide6 desktop interface and a Flask web
interface. Both use the same Python analysis logic.

## What changed

This assignment adds a `pytest` suite and a **Testing** page in the app. The
page can run offline tests, online reference comparisons, or both. It shows
the latest status, counts, test details, logs, and—when a reference result is
available—a comparison with the app's result.

Offline tests cover sequence handling, calculations, structure parsing,
reporting, and app services. Online tests compare analyses with public
references such as RCSB, ScanProsite, ExPASy ProtParam, and PeptideCutter.
Calculations for molecular weight, pI, and protease cleavage were aligned with
the conventions used by their linked calculators.

## Install dependencies

All desktop, web, and testing dependencies are in one file:

```powershell
python -m pip install -r requirements.txt
```

## Start the app

From the `day05` folder, run either interface:

```powershell
python run_app.py
```

```powershell
python run_web.py
```

In the app, open **Testing** and choose the offline, online, or all-tests
action. Review and confirm the test inputs in the dialog before the run.

## Run tests from the command line

Run the offline suite (online checks are skipped by default):

```powershell
python -m pytest -v
```

Run offline and online checks:

```powershell
python -m pytest -v --run-online
```

Online checks require an internet connection and send the configured protein
sequence to external analysis services; RCSB checks query the PDB identifier.
Uploaded structure files are parsed locally. The saved 9NND inputs are
configured in `tests/online_validation.json`. A valid `service_email` is
needed for some EMBL-EBI checks. Leave online checks disabled if you do not
want to make external requests.

## Reading the results

- **Passed** means the expected behavior or reference comparison matched.
- **Failed** means an assertion failed or the app result differed from the
  reference.
- **Skipped** means an online check was not enabled, its required input or
  contact email was unavailable, or no equivalent reference was available.

Some online comparisons rely on linked web forms because those calculators
do not document a REST API. Their availability or output format may change.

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