<template>
	<new-page-wrapper>
		<AppPage
			:title="t('Devices')"
			:description="t('Every client connected to this server. Select one to inspect it, run commands or open tunnels.')"
		>
			<template #actions>
				<AppButton
					variant="secondary"
					@click="addClientAccess?.open()"
				>
					<Plus
						class="h-4 w-4"
						aria-hidden="true"
					/>
					{{ t('Add device') }}
				</AppButton>
			</template>

			<NoClients
				v-if="loaded && totalCount === 0 && !loadError"
				@add="addClientAccess?.open()"
			/>

			<template v-else>
				<!-- Summary tiles (tablet/desktop) -->
				<div class="hidden gap-4 md:grid md:grid-cols-[repeat(auto-fit,minmax(150px,1fr))]">
					<div class="rounded-xl border border-app-border bg-app-surface px-[18px] py-4">
						<div class="text-[13px] font-medium text-app-text-3">
							{{ t('Total devices') }}
						</div>
						<div class="mt-1.5 text-[28px] font-bold tracking-tight text-app-text">
							{{ loaded ? stats.total : '–' }}
						</div>
					</div>
					<div class="rounded-xl border border-app-border bg-app-surface px-[18px] py-4">
						<div class="flex items-center gap-2 text-[13px] font-medium text-app-text-3">
							<span
								class="h-2 w-2 rounded-full bg-[#22C55E]"
								aria-hidden="true"
							/>{{ t('Online') }}
						</div>
						<div class="mt-1.5 text-[28px] font-bold tracking-tight text-app-text">
							{{ loaded ? stats.online : '–' }}
						</div>
					</div>
					<div class="rounded-xl border border-app-border bg-app-surface px-[18px] py-4">
						<div class="flex items-center gap-2 text-[13px] font-medium text-app-text-3">
							<span
								class="h-2 w-2 rounded-full border-2 border-app-text-4"
								aria-hidden="true"
							/>{{ t('Offline') }}
						</div>
						<div class="mt-1.5 text-[28px] font-bold tracking-tight text-app-text">
							{{ loaded ? stats.offline : '–' }}
						</div>
					</div>
					<div
						v-if="stats.reportingUpdates"
						class="rounded-xl border border-app-border bg-app-surface px-[18px] py-4"
					>
						<div class="text-[13px] font-medium text-app-text-3">
							{{ t('Security updates pending') }}
						</div>
						<div :class="['mt-1.5 text-[28px] font-bold tracking-tight', stats.security ? 'text-app-warn' : 'text-app-text']">
							{{ stats.security }}
						</div>
					</div>
					<button
						v-if="newest"
						type="button"
						class="rounded-xl border border-app-border bg-app-surface px-[18px] py-4 text-left hover:bg-app-hover"
						:title="t('Show devices whose client is older than {version}', { version: newest })"
						@click="filters.version = 'outdated'"
					>
						<div class="text-[13px] font-medium text-app-text-3">
							{{ t('Outdated clients') }}
						</div>
						<div :class="['mt-1.5 text-[28px] font-bold tracking-tight', stats.outdated ? 'text-app-warn' : 'text-app-text']">
							{{ stats.outdated }}
						</div>
						<div class="mt-0.5 text-xs text-app-text-3">
							<AppRich :text="t('newest is {version}')">
								<template #version>
									<span class="font-mono">{{ newest }}</span>
								</template>
							</AppRich>
						</div>
					</button>
				</div>

				<!-- Device list card -->
				<section
					:aria-label="t('Device list')"
					class="rounded-xl border border-app-border bg-app-surface"
				>
					<!-- Toolbar -->
					<div class="flex flex-wrap items-center gap-2.5 border-b border-app-border px-4 py-3.5">
						<div class="flex h-10 min-w-0 flex-1 basis-full items-center gap-2 rounded-[10px] border border-app-border-strong bg-app-surface px-3 sm:flex-none sm:basis-[200px] xl:basis-[220px] 2xl:basis-[280px]">
							<Search
								class="h-4 w-4 flex-none text-app-text-3"
								aria-hidden="true"
							/>
							<label
								for="device-filter"
								class="sr-only"
							>{{ t('Search by name, ID, IP, group, tag, OS or client version') }}</label>
							<input
								id="device-filter"
								v-model="filters.q"
								type="search"
								:placeholder="t('Search name, ID, IP, tag…')"
								class="h-full min-w-0 flex-1 border-0 bg-transparent p-0 text-[13px] text-app-text outline-hidden placeholder:text-app-text-4 focus:ring-0"
							>
						</div>
						<DeviceGroupPicker
							v-model="filters.group"
							:options="groupOptions"
						/>
						<OpSegmented
							v-model="filters.status"
							:options="statusOptions"
							:label="t('Filter by status')"
							size="sm"
						/>
						<button
							type="button"
							:aria-expanded="panelOpen"
							aria-controls="device-filter-panel"
							:class="[
								'inline-flex h-10 items-center gap-2 rounded-[10px] border px-3 text-[13px] font-medium transition-colors',
								panelOpen || panelCount
									? 'border-app-accent bg-app-accent/10 text-app-text hover:bg-app-accent/15'
									: 'border-app-border-strong bg-app-surface text-app-text-2 hover:bg-app-hover',
							]"
							@click="panelOpen = !panelOpen"
						>
							<SlidersHorizontal
								class="h-4 w-4"
								aria-hidden="true"
							/>
							{{ t('Filters') }}
							<span
								v-if="panelCount"
								class="rounded-md bg-app-accent px-1.5 text-xs font-semibold text-white"
							>{{ panelCount }}</span>
							<ChevronDown
								:class="['h-4 w-4 text-app-text-3 transition-transform', panelOpen ? 'rotate-180' : '']"
								aria-hidden="true"
							/>
						</button>
						<div class="ml-auto flex items-center gap-2.5">
							<button
								type="button"
								:aria-label="t('Reload the device list (filters are kept)')"
								:title="t('Reload the device list (filters are kept)')"
								class="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-app-border-strong bg-app-surface text-app-text-2 hover:bg-app-hover"
								@click="refresh"
							>
								<RefreshCw
									:class="['h-4 w-4', loading ? 'animate-spin' : '']"
									aria-hidden="true"
								/>
							</button>
							<DropdownMenu>
								<DropdownMenuTrigger as-child>
									<button
										type="button"
										:aria-label="t('Device list settings')"
										:title="t('Device list settings')"
										class="inline-flex h-10 w-10 items-center justify-center rounded-[10px] border border-app-border-strong bg-app-surface text-app-text-2 hover:bg-app-hover"
									>
										<Settings2
											class="h-4 w-4"
											aria-hidden="true"
										/>
									</button>
								</DropdownMenuTrigger>
								<DropdownMenuContent
									align="end"
									:side-offset="8"
									class="z-40 w-60 rounded-xl border border-app-border bg-app-surface p-1.5 text-app-text shadow-lg"
								>
									<div class="px-2.5 pb-1 pt-1.5 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3">
										{{ t('Row density') }}
									</div>
									<DropdownMenuItem
										v-for="option in densityOptions"
										:key="option.id"
										role="menuitemradio"
										:aria-checked="density === option.id"
										class="flex h-10 w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-2.5 text-left text-sm text-app-text focus:bg-app-hover focus:text-app-text data-[highlighted]:bg-app-hover"
										@select="density = option.id"
									>
										<Check
											:class="['h-4 w-4', density === option.id ? 'text-app-accent' : 'invisible']"
											aria-hidden="true"
										/>
										{{ option.label }}
									</DropdownMenuItem>
								</DropdownMenuContent>
							</DropdownMenu>
						</div>
					</div>

					<!-- More filters (expandable) -->
					<div
						v-show="panelOpen"
						id="device-filter-panel"
						class="grid gap-x-8 gap-y-4 border-b border-app-border bg-app-surface-2 px-4 py-4 md:grid-cols-2 xl:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)]"
					>
						<fieldset class="min-w-0">
							<legend class="mb-1.5 text-[13px] font-medium text-app-text-2">
								{{ t('Platform') }}
							</legend>
							<div class="flex flex-wrap gap-1.5">
								<button
									v-for="p in platformOptions"
									:key="p.value"
									type="button"
									:aria-pressed="filters.platforms.includes(p.value)"
									:class="toggleChipClass(filters.platforms.includes(p.value))"
									@click="toggleIn('platforms', p.value)"
								>
									{{ p.label }}<span class="text-xs opacity-80">{{ p.count }}</span>
								</button>
							</div>
						</fieldset>
						<div class="min-w-0">
							<ThemedSelect
								id="device-version-filter"
								:model-value="filters.version || 'any'"
								:options="versionOptions"
								:label="t('Client version')"
								@update:model-value="filters.version = $event === 'any' ? '' : String($event)"
							/>
						</div>
						<div class="min-w-0">
							<ThemedSelect
								id="device-updates-filter"
								:model-value="filters.updates"
								:options="updatesOptions"
								:label="t('Updates')"
								@update:model-value="filters.updates = $event"
							/>
							<ThemedSelect
								v-if="anyDirect || filters.direct !== 'any'"
								id="device-direct-filter"
								:model-value="filters.direct"
								:options="directOptions"
								:label="t('Direct connections')"
								class="mt-3"
								@update:model-value="filters.direct = $event"
							/>
						</div>
						<fieldset class="min-w-0">
							<legend class="mb-1.5 text-[13px] font-medium text-app-text-2">
								{{ t('Tags') }} <span class="font-normal text-app-text-3">{{ t('(devices with all selected)') }}</span>
							</legend>
							<div
								v-if="tagOptions.length"
								class="flex max-h-28 flex-wrap gap-1.5 overflow-y-auto"
							>
								<button
									v-for="tag in tagOptions"
									:key="tag.value"
									type="button"
									:aria-pressed="filters.tags.includes(tag.value)"
									:class="toggleChipClass(filters.tags.includes(tag.value))"
									@click="toggleIn('tags', tag.value)"
								>
									{{ tag.value }}<span class="text-xs opacity-80">{{ tag.count }}</span>
								</button>
							</div>
							<p
								v-else
								class="text-[13px] text-app-text-3"
							>
								{{ t('No device has tags.') }}
							</p>
						</fieldset>
					</div>

					<!-- Active filters -->
					<div
						v-if="chips.length"
						class="flex flex-wrap items-center gap-1.5 border-b border-app-border-subtle px-4 py-2.5"
						role="group"
						:aria-label="t('Active filters')"
					>
						<span
							v-for="chip in chips"
							:key="chip.key"
							class="inline-flex h-7 max-w-full items-center gap-1 rounded-lg bg-app-chip pl-2.5 pr-1 text-xs font-medium text-app-text"
						>
							<span class="truncate">{{ chip.label }}</span>
							<button
								type="button"
								class="inline-flex h-5 w-5 flex-none items-center justify-center rounded text-app-text-2 hover:bg-app-hover hover:text-app-text"
								:aria-label="t('Remove filter {filter}', { filter: chip.label })"
								@click="Object.assign(filters, removeFilterChip(filters, chip))"
							>
								<X
									class="h-3.5 w-3.5"
									aria-hidden="true"
								/>
							</button>
						</span>
						<button
							type="button"
							class="ml-1 text-xs font-medium text-app-link hover:underline"
							@click="clearFilters"
						>
							{{ t('Clear all') }}
						</button>
					</div>

					<!-- Selection bar -->
					<div
						v-if="selectedIds.length"
						class="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-app-border bg-app-accent/5 px-4 py-2.5 text-[13px]"
						role="region"
						:aria-label="t('Selected devices')"
					>
						<span class="font-semibold text-app-text">{{ tn('{n} selected', '{n} selected', selectedIds.length) }}</span>
						<span
							v-if="hiddenSelectedCount"
							class="text-app-text-3"
						>{{ tn('{n} hidden by filters', '{n} hidden by filters', hiddenSelectedCount) }}</span>
						<button
							v-if="!allVisibleSelected && rows.length"
							type="button"
							class="font-medium text-app-link hover:underline"
							@click="selectVisible(true)"
						>
							{{ tn('Select all {n} shown', 'Select all {n} shown', rows.length) }}
						</button>
						<button
							type="button"
							class="font-medium text-app-link hover:underline"
							@click="selectedIds = []"
						>
							{{ t('Clear selection') }}
						</button>
						<span class="ml-auto flex flex-wrap items-center gap-3">
							<span
								v-if="selectedOffline"
								class="text-app-text-3"
							>{{ selectedOnlineIds.length ? tn('{n} offline device is left out', '{n} offline devices are left out', selectedOffline) : t('All selected devices are offline') }}</span>
							<AppButton
								variant="secondary"
								size="sm"
								:title="selectedOffline ? undefined : t('Only offline devices can be deleted')"
								:disabled="!selectedOffline"
								@click="openDelete(selectedClients)"
							>
								<Trash2
									class="h-4 w-4"
									aria-hidden="true"
								/>
								{{ selectedOffline ? tn('Delete {n} offline', 'Delete {n} offline', selectedOffline) : t('Delete') }}
							</AppButton>
							<AppButton
								v-if="restartEntryId"
								variant="secondary"
								size="sm"
								:disabled="!selectedOnlineIds.length"
								@click="restartSelection"
							>
								<Power
									class="h-4 w-4"
									aria-hidden="true"
								/>
								{{ tn('Restart {n}', 'Restart {n}', selectedOnlineIds.length) }}
							</AppButton>
							<AppButton
								size="sm"
								:disabled="!selectedOnlineIds.length"
								@click="runOnSelection"
							>
								<Terminal
									class="h-4 w-4"
									aria-hidden="true"
								/>
								{{ tn('Run command on {n}', 'Run command on {n}', selectedOnlineIds.length) }}
							</AppButton>
						</span>
					</div>

					<!-- Phone summary line -->
					<div
						v-if="loaded"
						class="border-b border-app-border-subtle px-4 py-2.5 text-[13px] text-app-text-3 md:hidden"
					>
						{{ tn('{n} online', '{n} online', stats.online) }} · {{ tn('{n} offline', '{n} offline', stats.offline) }}<template v-if="stats.security">
							· <span class="font-semibold text-app-warn">{{ tn('{n} security update', '{n} security updates', stats.security) }}</span>
						</template>
					</div>

					<!-- Table (tablet/desktop) -->
					<div
						v-if="rows.length"
						v-list-scroll
						class="relative hidden overflow-x-auto md:block"
					>
						<table class="w-full border-collapse text-sm">
							<thead>
								<tr class="bg-app-surface-2 text-left">
									<th
										scope="col"
										class="w-10 border-b border-app-border py-2.5 pl-4 pr-1"
									>
										<input
											type="checkbox"
											class="h-[18px] w-[18px] cursor-pointer rounded align-middle accent-app-accent"
											:checked="allVisibleSelected"
											:indeterminate="someVisibleSelected && !allVisibleSelected"
											:aria-label="allVisibleSelected ? t('Deselect the devices shown') : t('Select the devices shown')"
											@change="selectVisible(!allVisibleSelected)"
										>
									</th>
									<th
										v-for="col in columns"
										:key="col.id"
										scope="col"
										:aria-sort="col.sort && sort.key === col.sort ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined"
										:class="['whitespace-nowrap border-b border-app-border px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.04em] text-app-text-3', col.class]"
									>
										<button
											v-if="col.sort"
											type="button"
											:class="['group inline-flex items-center gap-1 align-middle uppercase tracking-[0.04em] hover:text-app-text', sort.key === col.sort ? 'text-app-text' : '', col.align === 'right' ? 'flex-row-reverse' : '']"
											:title="col.sortTitle"
											@click="toggleSort(col.sort)"
										>
											{{ col.label }}
											<component
												:is="sort.key !== col.sort ? ChevronsUpDown : sort.dir === 'asc' ? ArrowUp : ArrowDown"
												:class="['h-3.5 w-3.5', sort.key === col.sort ? '' : 'opacity-0 group-hover:opacity-60']"
												aria-hidden="true"
											/>
										</button>
										<span
											v-else
											:class="col.id === 'actions' ? 'sr-only' : ''"
										>{{ col.label }}</span>
									</th>
								</tr>
							</thead>
							<tbody>
								<template
									v-for="row in rows"
									:key="row.client.id"
								>
									<tr :class="['hover:bg-app-hover', row.selected ? 'bg-app-accent/5' : '']">
										<td :class="['border-b border-app-border-subtle pl-4 pr-1', cellPad, row.expanded ? 'border-b-0' : '']">
											<input
												type="checkbox"
												class="h-[18px] w-[18px] cursor-pointer rounded align-middle accent-app-accent"
												:checked="row.selected"
												:aria-label="t('Select {name}', { name: row.client.name || row.client.id })"
												@change="toggleSelected(row.client.id)"
											>
										</td>
										<td :class="['w-full min-w-[160px] max-w-0 xl:min-w-[180px] border-b border-app-border-subtle px-3', cellPad, row.expanded ? 'border-b-0' : '']">
											<div class="flex min-w-0 items-center gap-3">
												<ClientIcon
													:os-full-name="row.client.os_full_name"
													:os-kernel="row.client.os_kernel"
													:os-family="row.client.os_family"
													:os="row.client.os"
													:tile="density === 'condensed' ? 28 : 36"
												/>
												<div class="min-w-0">
													<div class="flex items-center gap-1.5">
														<NuxtLink
															:to="`/dashboard/${row.client.id}`"
															class="truncate font-mono text-sm font-medium text-app-text hover:text-app-link hover:underline"
															:title="`ID ${row.client.id}`"
														>
															{{ row.client.name || row.client.id }}
														</NuxtLink>
														<Star
															v-if="row.favorite"
															class="h-3.5 w-3.5 flex-none fill-[#D97706] text-[#D97706]"
															role="img"
															:aria-label="t('Favorite')"
														/>
													</div>
													<div
														v-if="density !== 'condensed'"
														class="mt-0.5 truncate text-xs text-app-text-3"
													>
														{{ row.os || '—' }}
													</div>
													<div
														v-if="density === 'spacious' && row.client.tags?.length"
														class="mt-1 flex flex-wrap gap-1"
													>
														<span
															v-for="tag in row.client.tags"
															:key="tag"
															class="max-w-full truncate rounded border border-app-border-strong px-1.5 text-[11px] text-app-text-3"
														>{{ tag }}</span>
													</div>
												</div>
											</div>
										</td>
										<td :class="['whitespace-nowrap border-b border-app-border-subtle px-3', cellPad, row.expanded ? 'border-b-0' : '']">
											<span :class="['inline-flex items-center gap-2 text-[13px] font-medium', row.online ? 'text-app-ok' : 'text-app-text-3']">
												<span
													aria-hidden="true"
													:class="['h-2 w-2 rounded-full', row.online ? 'bg-[#22C55E]' : 'border-2 border-app-text-4']"
												/>
												{{ row.statusText }}
											</span>
											<DirectStateIcon
												v-if="row.direct"
												:outlook="row.direct"
												class="ml-2 align-[-2px]"
											/>
											<div
												v-if="row.updates.tone === 'security' || row.updates.tone === 'pending'"
												:class="['ml-2 inline text-xs xl:hidden', updatesToneClass[row.updates.tone]]"
											>
												{{ row.updates.text }}
											</div>
										</td>
										<td :class="['whitespace-nowrap border-b border-app-border-subtle px-3 font-mono text-[13px] text-app-text-2', cellPad, row.expanded ? 'border-b-0' : '']">
											{{ row.ip || '—' }}
										</td>
										<td :class="['hidden border-b border-app-border-subtle px-3 min-[1500px]:table-cell', cellPad, row.expanded ? 'border-b-0' : '']">
											<div class="flex max-w-[10rem] items-center gap-1.5 2xl:max-w-[14rem]">
												<button
													v-if="row.firstGroup"
													type="button"
													:aria-label="t('Show group {group}', { group: row.firstGroup })"
													class="min-w-0 truncate whitespace-nowrap rounded-md bg-app-chip px-2 py-[3px] font-mono text-xs font-medium text-app-text-2 hover:text-app-link"
													@click="filters.group = row.firstGroup"
												>
													{{ row.firstGroup }}
												</button>
												<button
													v-if="row.moreGroups.length"
													type="button"
													:title="row.moreGroups.join(', ')"
													:aria-label="tn('{n} more groups: {groups}. Show details', '{n} more groups: {groups}. Show details', row.moreGroups.length, { groups: row.moreGroups.join(', ') })"
													class="flex-none whitespace-nowrap rounded-md border border-app-border-strong px-1.5 py-[2px] text-xs font-medium text-app-text-3 hover:text-app-text"
													@click="toggleExpanded(row.client.id)"
												>
													+{{ row.moreGroups.length }}
												</button>
												<span
													v-if="!row.firstGroup"
													class="text-[13px] text-app-text-4"
												>—</span>
											</div>
										</td>
										<td :class="['hidden whitespace-nowrap border-b border-app-border-subtle px-3 font-mono text-[13px] lg:table-cell', cellPad, row.expanded ? 'border-b-0' : '']">
											<span
												v-if="row.client.version"
												:class="['inline-flex items-center gap-1', row.outdated ? 'font-medium text-app-warn' : 'text-app-text-2']"
												:title="row.outdated ? t('Older than the newest client ({version})', { version: newest }) : undefined"
											>
												<CircleArrowUp
													v-if="row.outdated"
													class="h-3.5 w-3.5"
													aria-hidden="true"
												/>
												{{ row.client.version }}
												<span
													v-if="row.outdated"
													class="sr-only"
												>{{ t('(outdated)') }}</span>
											</span>
											<span
												v-else
												class="text-app-text-4"
											>—</span>
										</td>
										<td :class="['hidden whitespace-nowrap border-b border-app-border-subtle px-3 text-right xl:table-cell', cellPad, row.expanded ? 'border-b-0' : '']">
											<span
												v-if="!row.client.updates_status"
												class="text-[13px] text-app-text-4"
												:title="row.updates.text"
											>n/a</span>
											<UpdatesCount
												v-else
												:count="row.updates.pending"
												kind="updates"
											/>
										</td>
										<td :class="['hidden whitespace-nowrap border-b border-app-border-subtle px-3 text-right xl:table-cell', cellPad, row.expanded ? 'border-b-0' : '']">
											<span
												v-if="!row.client.updates_status"
												class="text-[13px] text-app-text-4"
												:title="row.updates.text"
											>n/a</span>
											<UpdatesCount
												v-else
												:count="row.updates.security"
												kind="security"
											/>
										</td>
										<td :class="['whitespace-nowrap border-b border-app-border-subtle pl-3 pr-4 text-right', cellPad, row.expanded ? 'border-b-0' : '']">
											<div class="inline-flex items-center">
												<ConnectButton
													:device="row.client"
													variant="row"
												/>
												<button
													type="button"
													:aria-expanded="row.expanded"
													:aria-label="row.expanded ? t('Hide details of {name}', { name: row.client.name || row.client.id }) : t('Show details of {name}', { name: row.client.name || row.client.id })"
													:title="row.expanded ? t('Hide details') : t('Show details')"
													class="inline-flex h-9 w-9 items-center justify-center rounded-lg text-app-text-2 hover:bg-app-hover hover:text-app-text"
													@click="toggleExpanded(row.client.id)"
												>
													<ChevronDown
														:class="['h-4 w-4 transition-transform', row.expanded ? 'rotate-180' : '']"
														aria-hidden="true"
													/>
												</button>
												<DeviceActionsMenu
													:device="row.client"
													list
													small
													@action="onRowAction(row.client, $event)"
												/>
											</div>
										</td>
									</tr>
									<tr
										v-if="row.expanded"
										:class="row.selected ? 'bg-app-accent/5' : ''"
									>
										<td class="border-b border-app-border-subtle" />
										<td
											:colspan="columns.length"
											class="border-b border-app-border-subtle px-3 pb-4 pt-1"
										>
											<DeviceRowDetails
												:client="row.client"
												:newest="newest"
												:direct="row.direct"
												@copy-id="onRowAction(row.client, 'copy-id')"
												@group="filters.group = $event"
												@tag="addTagFilter"
											/>
										</td>
									</tr>
								</template>
							</tbody>
						</table>
					</div>

					<!-- Card list (phone) -->
					<ul
						v-if="rows.length"
						v-list-scroll
						class="flex flex-col md:hidden"
					>
						<li
							v-for="row in rows"
							:key="row.client.id"
							class="flex items-center border-b border-app-border-subtle hover:bg-app-hover"
						>
							<NuxtLink
								:to="`/dashboard/${row.client.id}`"
								class="flex min-w-0 flex-1 items-center gap-3 px-4 py-3.5 text-app-text"
							>
								<ClientIcon
									:os-full-name="row.client.os_full_name"
									:os-kernel="row.client.os_kernel"
									:os-family="row.client.os_family"
									:os="row.client.os"
									:tile="40"
								/>
								<span class="flex min-w-0 flex-1 flex-col gap-[3px]">
									<span class="flex items-center gap-1.5">
										<span class="truncate font-mono text-sm font-medium">{{ row.client.name || row.client.id }}</span>
										<Star
											v-if="row.favorite"
											class="h-3.5 w-3.5 flex-none fill-[#D97706] text-[#D97706]"
											role="img"
											:aria-label="t('Favorite')"
										/>
									</span>
									<span class="truncate text-xs text-app-text-3">
										<span
											v-if="row.ip"
											class="font-mono"
										>{{ row.ip }} · </span>{{ row.os }}
									</span>
									<span class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-app-text-3">
										<span
											v-if="row.client.version"
											:class="['font-mono', row.outdated ? 'font-medium text-app-warn' : '']"
										>v{{ row.client.version }}</span>
										<UpdatesCount
											:count="row.updates.pending"
											kind="updates"
											labelled
										/>
										<UpdatesCount
											:count="row.updates.security"
											kind="security"
											labelled
										/>
									</span>
								</span>
								<DirectStateIcon
									v-if="row.direct"
									:outlook="row.direct"
								/>
								<span :class="['inline-flex flex-none items-center gap-1.5 whitespace-nowrap text-xs font-medium', row.online ? 'text-app-ok' : 'text-app-text-3']">
									<span
										aria-hidden="true"
										:class="['h-2 w-2 rounded-full', row.online ? 'bg-[#22C55E]' : 'border-2 border-app-text-4']"
									/>
									{{ row.online ? t('Online') : t('Offline') }}
								</span>
							</NuxtLink>
							<ConnectButton
								v-if="row.online"
								:device="row.client"
								variant="row"
								class="mr-2"
							/>
						</li>
					</ul>

					<!-- Loading / error / empty -->
					<div
						v-if="!rows.length"
						class="px-4 py-12 text-center"
					>
						<template v-if="!loaded">
							<div class="text-sm text-app-text-3">
								{{ t('Loading devices…') }}
							</div>
						</template>
						<template v-else-if="loadError">
							<div class="text-[15px] font-semibold text-app-text">
								{{ t("Couldn't load devices") }}
							</div>
							<p class="mb-4 mt-1.5 text-[13px] text-app-text-3">
								{{ loadError }}
							</p>
							<AppButton
								variant="secondary"
								size="sm"
								@click="refresh"
							>
								{{ t('Try again') }}
							</AppButton>
						</template>
						<template v-else>
							<div class="text-[15px] font-semibold text-app-text">
								{{ t('No devices match these filters') }}
							</div>
							<p class="mb-4 mt-1.5 text-[13px] text-app-text-3">
								{{ filters.group === 'favorites' && !favorites.length ? t('Mark devices as favorites with the star on their page.') : t('Try another group or status, or clear the search text.') }}
							</p>
							<AppButton
								variant="secondary"
								size="sm"
								@click="clearFilters"
							>
								{{ t('Clear filters') }}
							</AppButton>
						</template>
					</div>

					<div class="flex flex-wrap items-center justify-between gap-2 rounded-b-xl bg-app-surface-2 px-4 py-3 text-[13px] text-app-text-3">
						<span>{{ tn('Showing {shown} of {n} devices', 'Showing {shown} of {n} devices', stats.total, { shown: rows.length }) }}</span>
						<span v-if="lastRefreshed">{{ t('Last refreshed {when}', { when: refreshedLabel }) }}</span>
					</div>
				</section>
			</template>
		</AppPage>

		<DeleteDevicesDialog
			v-model="deleteOpen"
			:devices="deleteTargets"
			@deleted="onDeleted"
		/>
		<MoveDeviceDialog
			v-if="moveTarget"
			v-model="moveOpen"
			:device="moveTarget"
			@moved="onDeleted([moveTarget.id])"
		/>
		<AddClientAccess ref="addClientAccess" />
	</new-page-wrapper>
</template>

<script setup lang="ts">
import { useClipboard, useIntervalFn, useLocalStorage } from '@vueuse/core';
import {
	ArrowDown,
	ArrowUp,
	Check,
	ChevronDown,
	ChevronsUpDown,
	CircleArrowUp,
	Plus,
	Power,
	RefreshCw,
	Search,
	Settings2,
	SlidersHorizontal,
	Star,
	Terminal,
	Trash2,
	X,
} from 'lucide-vue-next';
import AddClientAccess from '~/components/clients/AddClientAccess.vue';
import ThemedSelect from '~/components/custom/ThemedSelect.vue';
import ClientIcon from '~/components/device/ClientIcon.vue';
import ConnectButton from '~/components/device/ConnectButton.vue';
import DeleteDevicesDialog from '~/components/device/DeleteDevicesDialog.vue';
import DeviceActionsMenu from '~/components/device/DeviceActionsMenu.vue';
import MoveDeviceDialog from '~/components/device/MoveDeviceDialog.vue';
import DeviceGroupPicker from '~/components/device/DeviceGroupPicker.vue';
import DirectStateIcon from '~/components/direct/DirectStateIcon.vue';
import DeviceRowDetails from '~/components/device/DeviceRowDetails.vue';
import OpSegmented from '~/components/operate/OpSegmented.vue';
import UpdatesCount from '~/components/operate/UpdatesCount.vue';
import {
	isClientOnline,
	osLabel,
	relativeTime,
	updatesInfo,
	updatesToneClass,
	useFavoriteDevices,
} from '~/components/device/deviceHelpers';
import {
	DEFAULT_FILTERS,
	activeFilterChips,
	compareVersions,
	defaultSortDir,
	filtersFromQuery,
	filtersToQuery,
	isOutdated,
	matchesFilters,
	newestVersion,
	panelFilterCount,
	platformOf,
	removeFilterChip,
	sortClients,
	type DeviceFilters,
	type DirectFilter,
	type DeviceSort,
	type SortKey,
	type StatusFilter,
	type UpdatesFilter,
} from '~/utils/deviceList';
import { DIRECT_STATES, stateLabel } from '~/utils/direct';
import type { Client } from '~/types';
import AppRich from '~/components/app/AppRich.vue';
import { t, tc, tn } from '~/utils/i18n';

type Density = 'condensed' | 'comfortable' | 'spacious';

const { $api } = useNuxtApp();
const route = useRoute();
const router = useRouter();
const snackbar = useSnackbar();
const { copy } = useClipboard();
const clientStore = useClientStore();
const statusStore = useStatusStore();
const { favorites, isFavorite, toggleFavorite } = useFavoriteDevices();

const clients = ref<Client[]>([]);
const totalCount = ref(0);
const loaded = ref(false);
const loading = ref(false);
const loadError = ref('');
const lastRefreshed = ref<Date | null>(null);
const now = ref(Date.now());
useIntervalFn(() => {
	now.value = Date.now();
}, 30000);

// Filters and sort live in the URL query (keys in utils/deviceList.ts), so views can be bookmarked.
const initial = filtersFromQuery(route.query);
const filters = reactive<DeviceFilters>(initial.filters);
const sort = ref<DeviceSort>(initial.sort);
const panelOpen = ref(panelFilterCount(initial.filters) > 0);
const density = useLocalStorage<Density>('openrport-device-list-density', 'comfortable');

const statusOptions = computed<{ value: StatusFilter; label: string }[]>(() => [
	{ value: 'any', label: t('Any status') },
	{ value: 'online', label: t('Online') },
	{ value: 'offline', label: t('Offline') },
]);
const updatesOptions = computed<{ value: UpdatesFilter; label: string }[]>(() => [
	{ value: 'any', label: t('Any') },
	{ value: 'pending', label: t('Updates pending') },
	{ value: 'security', label: t('Security updates pending') },
	{ value: 'reboot', label: t('Reboot pending') },
	{ value: 'unreported', label: t('Not reported') },
]);
const { status: directStatus, any: anyDirect, load: loadDirect } = useDirectStatus();
const directOptions = computed<{ value: DirectFilter; label: string }[]>(() => [
	{ value: 'any', label: t('Any') },
	...DIRECT_STATES.map(value => ({ value, label: stateLabel(value) })),
]);
const densityOptions = computed<{ id: Density; label: string }[]>(() => [
	{ id: 'condensed', label: t('Condensed, single line') },
	{ id: 'comfortable', label: t('Comfortable, with OS') },
	{ id: 'spacious', label: t('Spacious, with tags') },
]);
const columns = computed<{ id: string; label: string; sortTitle?: string; class: string; sort?: SortKey; align?: 'right' }[]>(() => [
	{ id: 'device', label: t('Device'), sortTitle: t('Sort by device'), class: '', sort: 'name' },
	{ id: 'status', label: t('Status'), sortTitle: t('Sort by status'), class: '', sort: 'status' },
	{ id: 'ip', label: t('IP address'), sortTitle: t('Sort by ip address'), class: '', sort: 'ip' },
	{ id: 'groups', label: t('Groups'), sortTitle: t('Sort by groups'), class: 'hidden min-[1500px]:table-cell', sort: 'groups' },
	{ id: 'version', label: tc('column', 'Client'), sortTitle: t('Sort by client'), class: 'hidden lg:table-cell', sort: 'version' },
	{ id: 'updates', label: t('Updates'), sortTitle: t('Sort by updates'), class: 'hidden text-right xl:table-cell', sort: 'updates', align: 'right' },
	{ id: 'security', label: tc('column', 'Security'), sortTitle: t('Sort by security'), class: 'hidden text-right xl:table-cell', sort: 'security', align: 'right' },
	{ id: 'actions', label: t('Actions'), class: 'w-[96px]' },
]);
const cellPad = computed(() => (density.value === 'condensed' ? 'py-2' : 'py-3'));

// --- selection and expansion (kept by client ID across filtering and sorting) ---
const selectedIds = ref<string[]>([]);
const selectedSet = computed(() => new Set(selectedIds.value));
const expandedIds = ref<string[]>([]);

async function loadClients() {
	loading.value = true;
	try {
		const all: Client[] = [];
		let offset = 0;
		let count = 0;
		// Page through the whole fleet (500 per request is the server maximum).
		do {
			const response = await $api.clients.listFleet(offset);
			all.push(...(response?.data ?? []));
			count = response?.meta?.count ?? all.length;
			offset += 500;
		} while (all.length < count && offset < 20000);
		clients.value = all;
		totalCount.value = count;
		loadError.value = '';
		// Forget selected devices that are gone.
		const ids = new Set(all.map(c => c.id));
		selectedIds.value = selectedIds.value.filter(id => ids.has(id));
	}
	catch (e) {
		console.error('Error loading clients:', e);
		loadError.value = t('The server did not return the device list. Check your connection and try again.');
	}
	finally {
		loading.value = false;
		loaded.value = true;
		lastRefreshed.value = new Date();
		now.value = Date.now();
	}
}

async function loadGroups() {
	try {
		await clientStore.loadGroups();
	}
	catch (e) {
		console.error('Error loading client groups:', e);
	}
}

async function refresh() {
	await Promise.all([loadClients(), loadGroups(), loadDirect()]);
}

onMounted(refresh);

// The newest of the fleet's clients and the published client (what the update script installs), so a release
// flags every older client before the first device runs it.
onMounted(() => statusStore.ensureStatus());
const newest = computed(() => newestVersion([
	...clients.value.map(c => c.version),
	statusStore.status?.latest_client_version,
]));

/** Counts of distinct values. */
function tally(values: string[]): Map<string, number> {
	const counts = new Map<string, number>();
	values.forEach(v => counts.set(v, (counts.get(v) ?? 0) + 1));
	return counts;
}

const groupOptions = computed(() => [
	{ id: 'all', label: t('All devices'), count: totalCount.value },
	{ id: 'favorites', label: t('Favorites'), count: clients.value.filter(c => isFavorite(c.id)).length, description: t('Devices you starred in this browser') },
	...clientStore.groups.map(g => ({
		id: g.id,
		label: g.id,
		count: clients.value.filter(c => (c.groups ?? []).includes(g.id)).length || g.num_clients || 0,
		description: g.description,
	})),
]);

// i18n-ignore
const PLATFORM_LABELS: Record<string, string> = { linux: 'Linux', windows: 'Windows', darwin: 'macOS', freebsd: 'FreeBSD' };
const platformLabel = (p: string) => (p === 'unknown' ? t('Unknown') : PLATFORM_LABELS[p] ?? p.charAt(0).toUpperCase() + p.slice(1));
const platformOptions = computed(() => {
	const counts = tally(clients.value.map(platformOf));
	filters.platforms.forEach(p => counts.set(p, counts.get(p) ?? 0));
	return [...counts].sort((a, b) => b[1] - a[1]).map(([value, count]) => ({ value, label: platformLabel(value), count }));
});

const stats = computed(() => {
	const online = clients.value.filter(c => isClientOnline(c)).length;
	return {
		total: totalCount.value,
		online,
		offline: clients.value.length - online,
		reportingUpdates: clients.value.some(c => !!c.updates_status),
		security: clients.value.reduce((n, c) => n + (c.updates_status?.security_updates_available ?? 0), 0),
		outdated: clients.value.filter(c => isOutdated(c.version, newest.value)).length,
	};
});

const versionOptions = computed(() => {
	const counts = tally(clients.value.map(c => c.version).filter((v): v is string => !!v));
	if (filters.version && filters.version !== 'outdated') counts.set(filters.version, counts.get(filters.version) ?? 0);
	const versions = [...counts].sort((a, b) => compareVersions(b[0], a[0]));
	return [
		{ value: 'any', label: t('Any version') },
		...(newest.value ? [{ value: 'outdated', label: t('Older than {version} ({count})', { version: newest.value, count: stats.value.outdated }) }] : []),
		...versions.map(([v, n]) => ({ value: v, label: `${v} (${n})` })),
	];
});

const tagOptions = computed(() => {
	const counts = tally(clients.value.flatMap(c => c.tags ?? []));
	filters.tags.forEach(tag => counts.set(tag, counts.get(tag) ?? 0));
	return [...counts].sort((a, b) => a[0].localeCompare(b[0])).map(([value, count]) => ({ value, count }));
});

const toggleChipClass = (on: boolean) => [
	'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors',
	on ? 'border-app-accent bg-app-accent text-white' : 'border-app-border-strong bg-app-surface text-app-text-2 hover:bg-app-hover',
];

function toggleIn(field: 'platforms' | 'tags', value: string) {
	filters[field] = filters[field].includes(value)
		? filters[field].filter(v => v !== value)
		: [...filters[field], value];
}

function addTagFilter(tag: string) {
	if (!filters.tags.includes(tag)) filters.tags = [...filters.tags, tag];
}

const chips = computed(() => activeFilterChips(filters, { platformLabel }));
const panelCount = computed(() => panelFilterCount(filters));

const rows = computed(() => {
	const ctx = { isFavorite, newest: newest.value };
	const expanded = new Set(expandedIds.value);
	const matching = clients.value.filter(c => matchesFilters({ ...c, direct: directStatus.value[c.id]?.state }, filters, ctx));
	return sortClients(matching, sort.value.key, sort.value.dir).map((c) => {
		const online = isClientOnline(c);
		const seen = relativeTime(c.disconnected_at);
		const groups = c.groups ?? [];
		return {
			client: c,
			online,
			favorite: isFavorite(c.id),
			selected: selectedSet.value.has(c.id),
			expanded: expanded.has(c.id),
			outdated: isOutdated(c.version, ctx.newest),
			os: osLabel(c),
			ip: c.ipv4?.[0] ?? '',
			firstGroup: groups[0] ?? '',
			moreGroups: groups.slice(1),
			statusText: online ? t('Online') : (seen ? t('Offline · {seen}', { seen }) : t('Offline')),
			updates: updatesInfo(c),
			direct: directStatus.value[c.id],
		};
	});
});

const allVisibleSelected = computed(() => rows.value.length > 0 && rows.value.every(r => r.selected));
const someVisibleSelected = computed(() => rows.value.some(r => r.selected));
const hiddenSelectedCount = computed(() => {
	const shown = new Set(rows.value.map(r => r.client.id));
	return selectedIds.value.filter(id => !shown.has(id)).length;
});
const selectedOnlineIds = computed(() => clients.value
	.filter(c => selectedSet.value.has(c.id) && isClientOnline(c))
	.map(c => c.id));
const selectedOffline = computed(() => selectedIds.value.length - selectedOnlineIds.value.length);

function toggleSelected(id: string) {
	selectedIds.value = selectedSet.value.has(id)
		? selectedIds.value.filter(s => s !== id)
		: [...selectedIds.value, id];
}

function selectVisible(on: boolean) {
	const visible = rows.value.map(r => r.client.id);
	if (on) {
		selectedIds.value = [...new Set([...selectedIds.value, ...visible])];
	}
	else {
		const drop = new Set(visible);
		selectedIds.value = selectedIds.value.filter(id => !drop.has(id));
	}
}

function toggleExpanded(id: string) {
	expandedIds.value = expandedIds.value.includes(id)
		? expandedIds.value.filter(e => e !== id)
		: [...expandedIds.value, id];
}

/** Opens Execute with the selected online devices as targets (pick code or a library entry there). */
function runOnSelection() {
	if (!selectedOnlineIds.value.length) return;
	navigateTo({ path: '/execute', query: { clients: selectedOnlineIds.value } });
}

// The built-in "restart" library entry (older servers don't have one: no Restart button then).
const runLibrary = useRunLibrary();
const restartEntryId = ref('');
async function loadRestartEntry() {
	try {
		restartEntryId.value = (await runLibrary.listAll()).find(e => e.builtinKey === 'restart')?.id ?? '';
	}
	catch {
		restartEntryId.value = '';
	}
}
// Only needed once something is selected.
watch(() => selectedIds.value.length > 0, (any) => {
	if (any && !restartEntryId.value) loadRestartEntry();
}, { immediate: true });

/** Opens Execute with the selected online devices and the Restart entry chosen; the user reviews and clicks Run. */
function restartSelection() {
	if (!selectedOnlineIds.value.length || !restartEntryId.value) return;
	navigateTo({ path: '/execute', query: { clients: selectedOnlineIds.value, entry: restartEntryId.value } });
}

function toggleSort(key: SortKey) {
	sort.value = sort.value.key === key
		? { key, dir: sort.value.dir === 'asc' ? 'desc' : 'asc' }
		: { key, dir: defaultSortDir(key) };
}

// Keep the URL query and the filters/sort in step, both ways (typing, back/forward).
const queryKey = (q: typeof route.query) => {
	const parsed = filtersFromQuery(q);
	return JSON.stringify(filtersToQuery(parsed.filters, parsed.sort));
};
watch([filters, sort], () => {
	const next = filtersToQuery(filters, sort.value);
	if (queryKey(route.query) === JSON.stringify(next)) return;
	router.replace({ query: { ...route.query, ...next } });
}, { deep: true });
watch(() => route.query, (query) => {
	if (queryKey(query) === JSON.stringify(filtersToQuery(filters, sort.value))) return;
	const parsed = filtersFromQuery(query);
	Object.assign(filters, parsed.filters);
	sort.value = parsed.sort;
});

function clearFilters() {
	Object.assign(filters, { ...DEFAULT_FILTERS, platforms: [], tags: [] });
}

async function onRowAction(client: Client, action: string) {
	switch (action) {
		case 'command':
			navigateTo(`/dashboard/${client.id}?tab=run`);
			break;
		case 'tunnel':
			navigateTo(`/dashboard/${client.id}?tab=tunnels`);
			break;
		case 'favorite':
			toggleFavorite(client.id);
			break;
		case 'copy-id':
			await copy(client.id);
			snackbar.add({ type: 'success', text: t('Client ID copied') });
			break;
		case 'move':
			moveTarget.value = client;
			moveOpen.value = true;
			break;
		case 'delete':
			openDelete([client]);
			break;
	}
}

// --- moving a device to another organization (see MoveDeviceDialog); it leaves this list ---
const moveOpen = ref(false);
const moveTarget = ref<Client | null>(null);

// --- deleting devices (offline only; see DeleteDevicesDialog) ---
const deleteOpen = ref(false);
const deleteTargets = ref<Client[]>([]);
const selectedClients = computed(() => clients.value.filter(c => selectedSet.value.has(c.id)));

function openDelete(devices: Client[]) {
	deleteTargets.value = devices;
	deleteOpen.value = true;
}

function onDeleted(ids: string[]) {
	const gone = new Set(ids);
	clients.value = clients.value.filter(c => !gone.has(c.id));
	totalCount.value = Math.max(0, totalCount.value - ids.length);
	selectedIds.value = selectedIds.value.filter(id => !gone.has(id));
	expandedIds.value = expandedIds.value.filter(id => !gone.has(id));
	loadGroups();
}

const refreshedLabel = computed(() => {
	void now.value;
	return relativeTime(lastRefreshed.value);
});

// Add device = create client credentials, then show the install commands for them.
const addClientAccess = ref<InstanceType<typeof AddClientAccess> | null>(null);
</script>
