import { BYTES_PER_MIB } from "@/lib/file-size";
import { z } from "zod";

export const PHASE_ORDER = [
  "LAUNCH",
  "REGISTRATION",
  "IN_PROGRESS",
  "EVALUATION",
  "FINISHED",
] as const;

const dateField = (label: string) =>
  z
    .string()
    .min(1, `${label} is required`)
    .refine(
      (value) => Number.isFinite(new Date(value).getTime()),
      `Invalid ${label.toLowerCase()}`,
    );

export const hackathonPhaseSchema = z.object({
  phaseName: z.enum(PHASE_ORDER),
  description: z.string(),
  startAt: dateField("Phase start date"),
  endAt: dateField("Phase end date"),
});

export const hackathonSettingsSchema = z
  .object({
    minTeamMembers: z.int().min(1),
    maxTeamMembers: z.int().min(1),
    filesLimit: z.int().min(1),
    fileMaxSize: z
      .number()
      .positive("Maximum file size must be greater than 0")
      .refine((value) => {
        const bytes = Math.round(value * BYTES_PER_MIB);

        return bytes >= 1 && bytes <= 2_147_483_647;
      }, "File size must be positive and within the supported range"),
  })
  .superRefine((data, ctx) => {
    if (data.minTeamMembers > data.maxTeamMembers) {
      ctx.addIssue({
        code: "custom",
        message: "Minimum team size cannot exceed maximum team size",
        path: ["minTeamMembers"],
      });
    }
  });

export const hackathonSchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(1, "Title is required")
      .max(100, "Title must not exceed 100 characters"),

    description: z.string(),

    organizationName: z.string().trim().min(1, "Organization name is required"),

    startAt: dateField("Start date"),
    endAt: dateField("End date"),

    phases: z
      .array(hackathonPhaseSchema)
      .length(5, "A hackathon must contain exactly five phases"),

    settings: hackathonSettingsSchema,
  })
  .superRefine((data, ctx) => {
    const hackathonStart = new Date(data.startAt).getTime();
    const hackathonEnd = new Date(data.endAt).getTime();

    const validHackathonDates =
      Number.isFinite(hackathonStart) && Number.isFinite(hackathonEnd);

    if (validHackathonDates && hackathonStart >= hackathonEnd) {
      ctx.addIssue({
        code: "custom",
        message: "End date must be after start date",
        path: ["endAt"],
      });
    }

    for (let i = 0; i < data.phases.length; i++) {
      const phase = data.phases[i];

      const phaseStart = new Date(phase.startAt).getTime();
      const phaseEnd = new Date(phase.endAt).getTime();

      const validPhaseDates =
        Number.isFinite(phaseStart) && Number.isFinite(phaseEnd);

      if (phase.phaseName !== PHASE_ORDER[i]) {
        ctx.addIssue({
          code: "custom",
          message: `Expected ${PHASE_ORDER[i]} at position ${i + 1}`,
          path: ["phases", i, "phaseName"],
        });
      }

      if (!validPhaseDates) {
        continue;
      }

      if (phaseStart >= phaseEnd) {
        ctx.addIssue({
          code: "custom",
          message: "Phase end date must be after its start date",
          path: ["phases", i, "endAt"],
        });
      }

      if (validHackathonDates && i === 0 && phaseStart !== hackathonStart) {
        ctx.addIssue({
          code: "custom",
          message: "Launch phase must start when the hackathon begins.",
          path: ["phases", i, "startAt"],
        });
      }

      if (
        validHackathonDates &&
        i === data.phases.length - 1 &&
        phaseEnd !== hackathonEnd
      ) {
        ctx.addIssue({
          code: "custom",
          message: "Finished phase must end when the hackathon ends.",
          path: ["phases", i, "endAt"],
        });
      }

      if (i > 0) {
        const previousEnd = new Date(data.phases[i - 1].endAt).getTime();

        if (Number.isFinite(previousEnd) && phaseStart !== previousEnd) {
          ctx.addIssue({
            code: "custom",
            message: "Phase must start exactly when the previous phase ends.",
            path: ["phases", i, "startAt"],
          });
        }
      }
    }
  });

export type HackathonFormValues = z.infer<typeof hackathonSchema>;
