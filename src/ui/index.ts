// Punto de entrada de la interfaz: las pantallas importan de acá, nunca de `./primitives`.
export { cn } from "./cn";
export { Button } from "./primitives/button";
export { TextField } from "./text-field";
export { DateField } from "./date-field";
export { MoneyField } from "./money-field";
export { CheckboxField, SwitchField } from "./checkbox-field";
export { Field } from "./field";
export { Select, type SelectOption } from "./select";
export { Card, CardText, CardTitle } from "./card";
export { CardList, type CardListProps } from "./card-list";
export { Pagination } from "./pagination";
export { Dialog, BottomSheet } from "./dialog";
export { ConfirmDialog } from "./confirm-dialog";
export { ToastProvider, useToast } from "./toast";
export { EmptyState, ErrorState, LoadingState } from "./states";
export { PageHeader, helpHref } from "./page-header";
export { PinPad } from "./pin-pad";
export { QrCode } from "./qr-code";
export { StatusBadge } from "./status-badge";
export { FoldSection } from "./fold-section";
export { WeekdayPicker, normalizeWeekdays } from "./weekday-picker";
export { TimeRangeField } from "./time-range-field";
export {
  PriceWeekMap,
  segmentSource,
  type PriceMapDay,
  type PriceMapSegment,
} from "./price-week-map";
export {
  ReorderButtons,
  moveItem,
  type ReorderButtonsProps,
  type ReorderDirection,
} from "./reorder-buttons";
export { Tabs, type TabItem } from "./tabs";
export { ZoneSwatch, zoneColorClass } from "./zone-swatch";
export { useLiveQuery, backoffDelay, type LiveQueryState } from "./use-live-query";
export { LiveStatus, updatedText } from "./live-status";
export { OccupancyBar, OCCUPANCY_LABELS, type OccupancyStatus } from "./occupancy-bar";
export { HeatGrid, type HeatCell, type HeatRow } from "./heat-grid";
export { DayNavigator } from "./day-navigator";
export { dayLabel } from "./day-label";
export { QuantityStepper } from "./quantity-stepper";
export { SlotPicker, type SlotOption } from "./slot-picker";
export { TurnstileWidget, loadTurnstile, type TurnstileApi } from "./turnstile";
export { MonthCalendar, type CalendarDayStatus } from "./month-calendar";
export { StepHeader } from "./step-header";
export { AuditLine, formatAuditLine } from "./audit-line";
export { SearchBar } from "./search-bar";
export { ListFilters, FilterSelect } from "./list-filters";
export { LookupSelect, type LookupItem, type LookupSearch } from "./lookup-select";
export { useDebouncedValue } from "./use-debounced-value";
export { AdminFrame, splitNavItems, type NavItem } from "./frames/admin-frame";
export { PublicFrame, type PublicFrameData } from "./frames/public-frame";
export { PillLink } from "./public/pill-link";
export { FaqBrowser } from "./public/faq-browser";
export { PublicBanner, type BannerView } from "./public/public-banner";
export { PageBlocks, type MediaMap, type PageContext } from "./public/page-blocks";
export { RichText } from "./rich-text";
export { MediaGrid, MediaThumbnail } from "./media-grid";
export { ImageCropDialog, CROP_SHAPES } from "./image-crop-dialog";
export { MediaPicker } from "./media-picker";
export { MediaField } from "./media-field";
export { RichTextField } from "./rich-text-field";
export { SectionBand } from "./public/section-band";
export { AuthFrame } from "./frames/auth-frame";
export { KioskFrame } from "./frames/kiosk-frame";
export { SignaturePad } from "./signature-pad";
export { DEFAULT_BRAND, themeCss, type Brand } from "./theme";
export * as icons from "./icons";
export { WarningLink } from "./warning-link";
