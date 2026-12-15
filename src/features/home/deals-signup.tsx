"use client";

import { dealsEnabled } from "@/lib/deals-availability";
import Image from "next/image";
import { useCms } from "@/lib/cms/use-cms";
import { dealsBackground, dealsHeading } from "@/lib/cms/deals-copy";
import { ConsentFields, HoneypotField, PrivacyNotice } from "@/features/quote";
import {
	allowDigitsOnlyInput,
	emailPattern,
	phonePattern,
	sanitizePhoneInput,
	sanitizeZipInput,
	zipPattern,
} from "@/lib/forms";
import { buildLeadPayload, submitLead } from "@/lib/leads";
import { assetPath } from "@/lib/site";
import { X } from "lucide-react";
import { FormEvent, useId, useState } from "react";
import shared from "@/styles/shared.module.css";
import styles from "./deals-signup.module.css";

type Status = "idle" | "loading" | "success" | "error";

export function DealsSignup({
	id = "deals",
	titleKey = id,
	headingId,
	popup = false,
	onClose,
}: {
	id?: string;
	titleKey?: string | null;
	headingId?: string;
	popup?: boolean;
	onClose?: () => void;
}) {
	const ids = {
		name: useId(),
		phone: useId(),
		zip: useId(),
		email: useId(),
		error: useId(),
	};
	const cms = useCms();
	const copy = cms.copy.home.deals;
	const heading = dealsHeading(cms, titleKey);
	const background = dealsBackground(cms);
	const [status, setStatus] = useState<Status>("idle");
	const [errors, setErrors] = useState<Record<string, string>>({});

	async function onSubmit(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const form = event.currentTarget;
		const data = new FormData(form);
		const name = String(data.get("name") ?? "").trim();
		const phone = String(data.get("phone") ?? "").trim();
		const zip = String(data.get("zip") ?? "").trim();
		const email = String(data.get("email") ?? "").trim();
		const nextErrors: Record<string, string> = {};

		if (name.length < 2) nextErrors.name = "Enter your name.";
		if (!phonePattern.test(phone)) nextErrors.phone = "Enter a phone number.";
		if (!zipPattern.test(zip)) nextErrors.zip = "Enter a 5-digit ZIP code.";
		if (!email) nextErrors.email = "Enter your email.";
		else if (!emailPattern.test(email)) nextErrors.email = "Enter a valid email.";
		if (data.get("smsConsent") !== "yes") nextErrors.sms = "Check this box to continue.";
		if (data.get("emailConsent") !== "yes") nextErrors.emailConsent = "Check this box to continue.";

		setErrors(nextErrors);
		if (Object.keys(nextErrors).length > 0) {
			setStatus("error");
			if (hasFieldErrors(nextErrors)) document.getElementById(ids.error)?.focus();
			return;
		}

		setStatus("loading");
		try {
			await submitLead(
				buildLeadPayload({
					type: "deals",
					formId: popup ? "deals-popup" : "deals-signup",
					formLocation: popup ? "signup-popup" : "deals-signup",
					fields: { name, phone, zip, email, service: "Sign up" },
					photos: [],
					smsConsent: data.get("smsConsent") === "yes",
					emailConsent: data.get("emailConsent") === "yes",
				}),
				{ companyUrl: String(data.get("company_url") ?? "") },
			);
			form.reset();
			setStatus("success");
		} catch (error) {
			setStatus("error");
			setErrors({ form: error instanceof Error ? error.message : "Could not send the request." });
			document.getElementById(ids.error)?.focus();
		}
	}

	if (!dealsEnabled) return null;

	return (
		<section
			id={id}
			aria-labelledby={headingId ?? `${id}-heading`}
			className={popup ? `${styles.section} ${styles.sectionPopup}` : styles.section}
		>
			<div className={styles.container}>
				<div className={styles.panel}>
					<div className={styles.photo} aria-hidden="true">
						<Image
							src={assetPath(background)}
							alt=""
							fill
							sizes="(min-width: 900px) 72rem, 100vw"
							quality={65}
							loading="lazy"
							unoptimized={background.startsWith("/api/media/")}
							className={styles.photoImage}
						/>
					</div>
					<span className={styles.backgroundHit} data-cms-photo="copy.home.deals.background">
						Background
					</span>
					{onClose ? (
						<button type="button" className={styles.popupClose} onClick={onClose}>
							<X size={18} aria-hidden="true" />
							<span className={shared.visuallyHidden}>Close</span>
						</button>
					) : null}
					<div className={styles.content}>
						<h2 id={headingId ?? `${id}-heading`} className={styles.heading}>
							<span data-cms={heading.leadPath}>{heading.lead}</span>{" "}
							<span className={styles.accent} data-cms={heading.accentPath}>{heading.accent}</span>
						</h2>
						{status === "success" ? (
							<p role="status" className={styles.success}>
								<span data-cms="copy.home.deals.success">{copy.success}</span>
							</p>
						) : (
							<form
								onSubmit={onSubmit}
								noValidate
								className={styles.form}
								onChange={(event) => {
									const data = new FormData(event.currentTarget);
									setErrors((current) => clearFixedErrors(current, data));
								}}
							>
								<HoneypotField />
								{status === "error" && hasFieldErrors(errors) ? (
									<p
										id={ids.error}
										tabIndex={-1}
										role="alert"
										className={styles.formError}
									>
										<span data-cms={errors.form ? undefined : "copy.home.deals.error"}>
										{errors.form ?? copy.error}
									</span>
									</p>
								) : null}
								<div className={styles.grid}>
									<DealField
										id={ids.name}
										name="name"
										label={copy.nameLabel}
										cms="copy.home.deals.nameLabel"
										autoComplete="name"
										placeholder={copy.namePlaceholder}
										error={errors.name}
									/>
									<DealField
										id={ids.phone}
										name="phone"
										label={copy.phoneLabel}
										cms="copy.home.deals.phoneLabel"
										type="tel"
										inputMode="numeric"
										autoComplete="tel"
										placeholder={copy.phonePlaceholder}
										error={errors.phone}
										digitsOnly="phone"
									/>
									<DealField
										id={ids.zip}
										name="zip"
										label={requiredLabel(copy.zipLabel)}
										cms={copy.zipLabel === requiredLabel(copy.zipLabel) ? "copy.home.deals.zipLabel" : undefined}
										inputMode="numeric"
										autoComplete="postal-code"
										placeholder={copy.zipPlaceholder}
										error={errors.zip}
										required
										digitsOnly="zip"
									/>
									<DealField
										id={ids.email}
										name="email"
										label={requiredLabel(copy.emailLabel)}
										cms={copy.emailLabel === requiredLabel(copy.emailLabel) ? "copy.home.deals.emailLabel" : undefined}
										type="email"
										autoComplete="email"
										placeholder={copy.emailPlaceholder}
										error={errors.email}
										required
									/>
								</div>
								<div className={styles.consentWrap}>
									<ConsentFields
										tone="inverse"
										required
										invalidSms={Boolean(errors.sms)}
										invalidEmail={Boolean(errors.emailConsent)}
									/>
								</div>
								<button
									type="submit"
									disabled={status === "loading"}
									className={styles.submit}
								>
									<span data-cms={status === "loading" ? "copy.home.deals.sending" : "copy.home.deals.submit"}>
									{status === "loading" ? copy.sending : copy.submit}
								</span>
								</button>
								<div className={styles.privacyWrap}>
									<PrivacyNotice variant="signup" tone="inverse" />
								</div>
							</form>
						)}
					</div>
				</div>
			</div>
		</section>
	);
}

function hasFieldErrors(errors: Record<string, string>) {
	return Object.keys(errors).some((key) => key !== "sms" && key !== "emailConsent");
}

function clearFixedErrors(current: Record<string, string>, data: FormData) {
	if (Object.keys(current).length === 0) return current;
	const next = { ...current };
	const name = String(data.get("name") ?? "").trim();
	const phone = String(data.get("phone") ?? "").trim();
	const zip = String(data.get("zip") ?? "").trim();
	const email = String(data.get("email") ?? "").trim();
	if (name.length >= 2) delete next.name;
	if (phonePattern.test(phone)) delete next.phone;
	if (zipPattern.test(zip)) delete next.zip;
	if (email && emailPattern.test(email)) delete next.email;
	if (data.get("smsConsent") === "yes") delete next.sms;
	if (data.get("emailConsent") === "yes") delete next.emailConsent;
	return next;
}

function requiredLabel(label: string) {
	return label.replace(/\s*\(optional\)/gi, "").trim();
}

function DealField({
	id,
	name,
	label,
	cms,
	type = "text",
	autoComplete,
	inputMode,
	placeholder,
	error,
	required = false,
	digitsOnly,
}: {
	id: string;
	name: string;
	label: string;
	cms?: string;
	type?: string;
	autoComplete?: string;
	inputMode?: "numeric";
	placeholder: string;
	error?: string;
	required?: boolean;
	digitsOnly?: "phone" | "zip";
}) {
	return (
		<div className={styles.field}>
			<label htmlFor={id} className={styles.label}>
				<span data-cms={cms}>{label}</span>
				{required ? (
					<span className={styles.requiredMark} aria-hidden="true">
						*
					</span>
				) : null}
			</label>
			<input
				id={id}
				name={name}
				type={type}
				autoComplete={autoComplete}
				inputMode={inputMode}
				placeholder={placeholder}
				required={required}
				aria-required={required || undefined}
				aria-invalid={Boolean(error)}
				aria-describedby={error ? `${id}-error` : undefined}
				className={error ? `${styles.input} ${styles.inputInvalid}` : styles.input}
				onBeforeInput={digitsOnly ? allowDigitsOnlyInput : undefined}
				onInput={
					digitsOnly
						? (event) => {
								const input = event.currentTarget;
								const next =
									digitsOnly === "phone"
										? sanitizePhoneInput(input.value)
										: sanitizeZipInput(input.value);
								if (input.value !== next) input.value = next;
							}
						: undefined
				}
			/>
			{error ? (
				<p id={`${id}-error`} className={styles.error}>
					{error}
				</p>
			) : null}
		</div>
	);
}
