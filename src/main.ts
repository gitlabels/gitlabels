import * as core from "@actions/core";
import * as github from "@actions/github";
import { GitHub } from "@actions/github/lib/utils";
import fs from "fs";
import { readFile } from "fs/promises";

interface LabelUpdate {
  name: string;
  color: string;
  description?: string;
}

async function run() {
  try {
    const token = process.env.GITHUB_TOKEN
    if (!token) {
      core.setFailed("GITHUB_TOKEN environment variable is required.")
      return
    }

    const repo = github.context.repo

    const octokit = github.getOctokit(token, {
      userAgent: 'gitlabels-action'
    })

    const labelsPath = '.github/labels.json';
    if (!fs.existsSync(labelsPath)) {
      return;
    }

    let content = await readFile(labelsPath, "utf8");
    let labels = JSON.parse(content);

    if (!labels.forEach) {
      core.setFailed('labels.json file must contain array of label definitions.')
      return
    }

    let existingLabels = await listLabelsForRepo(octokit, repo)

    for (const newLabel of labels as LabelUpdate[]) {
      const name = newLabel.name;
      let color = newLabel.color;
      const description = newLabel.description;

      try {
        if (color.startsWith('#')) {
          color = color.substring(1);
        }

        const existingLabel = findLabel(existingLabels, name)
        if (existingLabel) {
          core.info(`Updating label ${name}`)

          await octokit.rest.issues.updateLabel({
            ...repo,
            name: existingLabel.name,
            new_name: name,
            color,
            description
          });
        }
        else {
          core.info(`Creating label ${name}`)

          await octokit.rest.issues.createLabel({
            ...repo,
            name,
            color,
            description
          });
        }
      }
      catch (error: any) {
        core.setFailed(`Failed to update label '${name}'. Error: ${error}`)
      }
    }
  }
  catch (error) {
    if (error instanceof Error) {
      core.setFailed(error.message);
    }
    else {
      core.setFailed(String(error));
    }
  }
}

type Octokit = InstanceType<typeof GitHub>

interface Repo {
  owner: string;
  repo: string;
}

interface Label {
  name: string;
}

async function listLabelsForRepo(octokit: Octokit, repo: Repo): Promise<Label[]> {
  return octokit.paginate(octokit.rest.issues.listLabelsForRepo, { ...repo, per_page: 100 })
}

// GitHub label names are case-insensitive.
function findLabel(labels: Label[], name: string): Label | undefined {
  const key = name.toLowerCase()
  return labels.find(label => label.name.toLowerCase() === key)
}

run();
