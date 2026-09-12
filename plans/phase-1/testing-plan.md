# Testing Plan

**Goal:** Validate that autonomous development actually works before building automation

---

## What We're Testing

**Core Question:** Can Claude autonomously build working software with minimal human intervention?

**Success Metric:** 80%+ of test projects complete successfully without human help (beyond starting the container)

---

## Testing Approach

### Phase A: Individual Agent Testing
Test each agent in isolation to ensure it works correctly.

**For each agent:**
1. Create minimal test scenario
2. Run agent with that scenario
3. Verify outputs match expectations
4. Document any issues
5. Refine agent definition
6. Retest until it works

**Example:**
- Agent: Frontend Developer
- Input: Tests + design system + spec
- Expected output: React components that make tests pass
- Validate: Tests actually pass, build succeeds, components use design system

### Phase B: Workflow Integration Testing
Test complete workflows end-to-end.

**Test with 5 sample projects:**

1. **Simple Static Page**
   - Single homepage
   - Hero + Features + CTA
   - Contact form (email only)
   - **Tests:** Basic HTML/CSS/JS generation

2. **Multi-Page Marketing Site**
   - 5-8 pages with navigation
   - Blog listing (static content)
   - Image galleries
   - **Tests:** Page structure, navigation, layouts

3. **Portfolio with Admin**
   - Public portfolio pages
   - Admin login
   - CRUD for projects
   - Database integration
   - **Tests:** Auth, database, CRUD operations

4. **Simple SaaS App**
   - User signup/login
   - User dashboard
   - CRUD for user data
   - API routes
   - **Tests:** Full-stack capabilities, multiple tables

5. **Community/Forum**
   - User auth
   - Posts/comments (nested)
   - User profiles
   - Search
   - **Tests:** Complex data relationships

### Phase C: Autonomous Success Rate Validation
Run each test project **3 times** to validate consistency.

**Metrics to track — three axes to optimize together, not just report:**
- **Run time** — wall-clock time to completion (already tracked per-agent in
  every `REPORT.md`'s Timeline table).
- **Cost** — token usage and API spend, captured automatically as of
  2026-08-22 via `--output-format json` in `container-tests/lib/common.sh`'s
  `run_claude()`, written to `workspace/.claude-usage.json` and archived
  with every run. See `container-tests/TESTING-CONVENTIONS.md`'s "Track
  cost, run time, and quality for every run" for what to report from it.
- **Quality** — success rate (% completing without escalation), tests pass,
  builds succeed, deploys work, Lighthouse scores, error recovery (how many
  errors, how many auto-resolved).

These three trade off against each other (e.g. a cheaper/faster model for a
simple step vs. a more capable one) — track all three together per run, not
just whichever is easiest to measure, so a change that helps one axis but
quietly hurts another doesn't go unnoticed.

---

## Test Execution Process

### For Each Test Project:

**1. Setup (5 minutes)**
```bash
# Start fresh container
docker run -v ./agents:/agents -v ./workspace:/workspace autonomous-dev

# Copy spec into workspace
cp specs/simple-static-page.json /workspace/.spec.json

# Initialize session
echo "Starting autonomous test run..."
```

**2. Execute (30-180 minutes)**
```bash
# Run autonomously - DO NOT INTERACT
claude --bg --bare \
  --system-prompt "Execute website workflow for /workspace/.spec.json" \
  --add-dir /workspace \
  --add-dir /agents

# Walk away - let it run
```

**3. Wait**
Don't touch anything. Let it run completely autonomously.

**4. Validate (15 minutes)**

Check results:
```bash
# Did it complete?
cat /workspace/.project-state.json | jq .status

# Tests passing?
cd /workspace && npm test

# Build works?
npm run build

# Deployed?
cat /workspace/.deployment-url.txt
```

**Manual validation:**
- Visit deployed URL
- Test all functionality
- Check mobile responsiveness
- Run Lighthouse audit
- Review code quality

**5. Document (10 minutes)**

Record:
- Success or failure
- Time taken
- Which agents were called
- Errors encountered
- How errors were resolved (or not)
- Code quality assessment
- What worked well
- What needs improvement

---

## Success Criteria

### Minimum Requirements

**Quantitative:**
- ≥80% success rate (4 out of 5 test projects)
- Average completion time: ≤3 hours
- All successful projects: Tests pass, builds succeed, deploys work

**Qualitative:**
- Code is readable and well-structured
- Tests actually validate requirements
- Design matches spec
- No critical bugs
- Mobile responsive
- Lighthouse score >90

### What Counts as Success

✅ **Success:**
- Project completes autonomously
- All acceptance criteria met
- Deployed and working
- No human intervention (except starting container)

❌ **Failure:**
- Escalated to human (except for expected cases like missing API keys)
- Core functionality missing
- Tests failing
- Won't build or deploy
- Critical bugs

⚠️ **Partial Success:**
- Completes but with non-critical issues
- 90%+ of acceptance criteria met
- Minor bugs that don't affect core functionality
- Count as success but note issues

---

## Iteration Process

When a test fails:

1. **Diagnose**
   - Which agent failed?
   - What went wrong?
   - Why did it fail?

2. **Fix Root Cause**
   - Update agent definition
   - Clarify instructions
   - Add error handling
   - Improve examples

3. **Retest**
   - Run same test project again
   - Verify fix worked
   - Check for side effects

4. **Document**
   - Note what was learned
   - Update agent definition
   - Add to "common issues" section

**Goal:** Each failure makes the system better.

---

## Validation Checklist

For each completed project:

**Functional:**
- [ ] All pages load without errors
- [ ] All forms work and validate
- [ ] All links work
- [ ] Database operations work (if applicable)
- [ ] Authentication works (if applicable)

**Technical:**
- [ ] `npm test` passes
- [ ] `npm run build` succeeds
- [ ] No TypeScript errors
- [ ] No console errors
- [ ] Deployed successfully

**Quality:**
- [ ] Mobile responsive (375px, 768px, 1920px)
- [ ] Lighthouse score >90
- [ ] No accessibility violations
- [ ] Design matches spec
- [ ] Code is clean and readable

**Requirements:**
- [ ] All acceptance criteria met
- [ ] All specified features present
- [ ] Edge cases handled

---

## Exit Criteria

**Phase 1 is complete when:**

✅ All core agents written and tested  
✅ Website workflow complete  
✅ 4+ out of 5 test projects succeed autonomously  
✅ Code quality meets standards  
✅ Average completion time acceptable (<3 hours)  
✅ Confident system works reliably  
✅ Ready to move to cloud automation (Phase 2)

**Do not proceed to Phase 2 until Phase 1 validates!**

---

## What We Learn

By the end of Phase 1 testing, we'll know:
- Which agents work well vs. struggle
- Common failure modes
- How long projects actually take
- Actual cost per project (API calls)
- What error handling is needed
- Where human intervention is required
- What makes agents successful

These learnings directly inform Phase 2 design.
