<!-- The last call to action, in the hero's night colors so the page ends the way it starts. -->
<template>
	<section
		class="border-t border-app-border bg-app-bg py-20 sm:py-24"
		aria-labelledby="home-cta"
	>
		<div class="mx-auto w-full max-w-6xl px-4 sm:px-6">
			<div class="relative overflow-hidden rounded-[28px] bg-[#10161F] px-6 py-12 text-white ring-1 ring-white/10 sm:px-12 sm:py-14">
				<div
					class="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_85%_60%,rgba(37,99,235,0.42),transparent_60%)]"
					aria-hidden="true"
				/>
				<div class="relative flex flex-col gap-10 md:flex-row md:items-center md:justify-between">
					<div class="max-w-xl">
						<h2
							id="home-cta"
							class="text-balance text-[30px] font-bold leading-[1.12] tracking-[-0.022em] sm:text-[38px]"
						>
							{{ t('Bring your first device online') }}
						</h2>
						<p class="mt-4 text-pretty text-[17px] leading-relaxed text-[#C2CAD6]">
							{{ t('Create your organization with your Google or Microsoft account, install the client, and reach the device from your browser.') }}
						</p>
						<div class="mt-8 flex flex-wrap gap-3">
							<AppButton to="/signup">
								{{ t('Start free trial') }}
							</AppButton>
							<a
								:href="docsPath('/docs/hosted/getting-started/')"
								class="inline-flex h-11 items-center justify-center rounded-[10px] border border-white/25 px-4 text-sm font-medium text-white transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#93B8FF]"
							>{{ t('Read the getting-started guide') }}</a>
						</div>
					</div>
					<img
						src="/img/procy-raccoon.svg"
						alt=""
						width="139"
						height="160"
						class="hidden h-40 w-auto shrink-0 md:block"
					>
				</div>
			</div>
		</div>
	</section>
</template>

<script setup lang="ts">
import { docsPath } from '~/utils/docs';
import { t } from '~/utils/i18n';
</script>
