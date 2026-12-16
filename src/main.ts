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
    const token = resolveToken()
    if (!token) {
      core.setFailed("A GitHub token is required: set the 'token' input (defaults to github.token).")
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

    const content = await readFile(labelsPath, "utf8");
    const { labels, errors } = parseLabels(content, labelsPath)

    if (errors.length > 0) {
      for (const error of errors) {
        core.error(error)
      }
      core.setFailed(`${labelsPath} is invalid (${errors.length} error(s)), no labels were changed.`)
      return
    }

    const existingLabels = await listLabelsForRepo(octokit, repo)

    for (const { name, color, description } of labels) {
      try {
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

// The 'token' input defaults to github.token, so it cannot tell an explicit
// value from the default. A GITHUB_TOKEN environment variable (the way v2.0
// took the token, often a PAT) therefore wins, to keep existing workflows
// working; it is deprecated in favour of the input.
function resolveToken(): string {
  const envToken = process.env.GITHUB_TOKEN
  if (envToken) {
    core.notice("Passing the token in the GITHUB_TOKEN environment variable is deprecated; use the 'token' input instead. The environment variable takes precedence over the input.")
    core.setSecret(envToken)
    return envToken
  }

  return core.getInput('token')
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

const COLOR_PATTERN = /^#?[0-9a-fA-F]{6}$/
const MAX_DESCRIPTION_LENGTH = 100

interface ParseResult {
  labels: LabelUpdate[];
  errors: string[];
}

// Validates the whole file up front, so that an invalid entry fails the run
// before any label is changed, and reports every problem at once.
function parseLabels(content: string, path: string): ParseResult {
  let data: unknown
  try {
    data = JSON.parse(content)
  }
  catch (error) {
    const message = error instanceof Error ? error.message : String(error)
    return { labels: [], errors: [`Failed to parse ${path} as JSON: ${message}`] }
  }

  if (!Array.isArray(data)) {
    return { labels: [], errors: [`${path} must contain a JSON array of label definitions.`] }
  }

  const labels: LabelUpdate[] = []
  const errors: string[] = []
  const seen = new Map<string, number>()

  data.forEach((item: unknown, index: number) => {
    const where = `${path}[${index}]`

    if (typeof item !== 'object' || item === null || Array.isArray(item)) {
      errors.push(`${where}: label definition must be an object.`)
      return
    }

    const { name, color, description } = item as Record<string, unknown>
    const itemErrors: string[] = []

    if (typeof name !== 'string' || name.trim() === '') {
      itemErrors.push(`${where}: 'name' must be a non-empty string.`)
    }

    if (typeof color !== 'string' || !COLOR_PATTERN.test(color)) {
      itemErrors.push(`${where}: 'color' must be a 6-digit hex color such as "d73a4a" or "#d73a4a", got ${JSON.stringify(color)}.`)
    }

    if (description !== undefined) {
      if (typeof description !== 'string') {
        itemErrors.push(`${where}: 'description' must be a string.`)
      }
      else if (description.length > MAX_DESCRIPTION_LENGTH) {
        itemErrors.push(`${where}: 'description' must be at most ${MAX_DESCRIPTION_LENGTH} characters long.`)
      }
    }

    if (typeof name === 'string' && name.trim() !== '') {
      const key = name.toLowerCase()
      const firstIndex = seen.get(key)
      if (firstIndex !== undefined) {
        itemErrors.push(`${where}: duplicate label name '${name}', already defined at ${path}[${firstIndex}] (names are case-insensitive).`)
      }
      else {
        seen.set(key, index)
      }
    }

    if (itemErrors.length > 0) {
      errors.push(...itemErrors)
      return
    }

    labels.push({
      name: name as string,
      color: (color as string).replace(/^#/, ''),
      description: description as string | undefined
    })
  })

  return { labels, errors }
}

// GitHub label names are case-insensitive.
function findLabel(labels: Label[], name: string): Label | undefined {
  const key = name.toLowerCase()
  return labels.find(label => label.name.toLowerCase() === key)
}

run();
