import { isHttpUrlOrPath } from '../../promotions/promotionRules';
import { formatTimeValue, toDateValue, toTimeValue } from '../../utils/crmDateTime';

/** Platform promotions as the web SuperAdmin page manages them. Times are India time. */
export type SlideAction = 'Empty' | 'Link' | 'Button' | 'Text';

export interface CampaignSummary {
  id: number;
  name: string;
  startDateTimeIst: string;
  endDateTimeIst: string;
  maxShowsPerUser: number;
  cooldownHours: number;
  isEnabled: boolean;
  status: string;
  slideCount: number;
}

export interface SlideImage {
  uri: string;
  name: string;
  type: string;
}

export interface SlideForm {
  /** Only for lists on the screen */
  key: string;
  id: number;
  actionType: SlideAction;
  targetUrl: string;
  buttonText: string;
  promotionalText: string;
  existingImageUrl: string | null;
  image: SlideImage | null;
}

export interface CampaignForm {
  id: number;
  name: string;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  maxShows: string;
  cooldownHours: string;
  isEnabled: boolean;
  slides: SlideForm[];
}

export const MAX_SLIDES = 10;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const IMAGE_TYPES: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp' };

let nextKey = 0;
export const newSlide = (): SlideForm => ({
  key: `slide-${++nextKey}`, id: 0, actionType: 'Empty', targetUrl: '', buttonText: '', promotionalText: '', existingImageUrl: null, image: null,
});

export const newCampaign = (today: string): CampaignForm => ({
  id: 0, name: '', startDate: today, startTime: '00:00', endDate: '', endTime: '00:00', maxShows: '3', cooldownHours: '24', isEnabled: true, slides: [newSlide()],
});

/** GET {id} → form. The server gives 12-hour times with AM/PM apart. */
export function toCampaignForm(data: any): CampaignForm {
  const slides: any[] = Array.isArray(data?.slides) ? data.slides : [];
  return {
    id: Number(data?.id) || 0,
    name: data?.name ?? '',
    startDate: toDateValue(data?.startDateTimeIst) ?? '',
    startTime: toTimeValue(`${data?.startTimeIst} ${data?.startPeriodIst}`) ?? '',
    endDate: toDateValue(data?.endDateTimeIst) ?? '',
    endTime: toTimeValue(`${data?.endTimeIst} ${data?.endPeriodIst}`) ?? '',
    maxShows: String(data?.maxShowsPerUser ?? 3),
    cooldownHours: String(data?.cooldownHours ?? 24),
    isEnabled: data?.isEnabled !== false,
    slides: slides.map((s) => ({
      ...newSlide(),
      id: Number(s?.id) || 0,
      actionType: (['Link', 'Button', 'Text'].includes(s?.actionType) ? s.actionType : 'Empty') as SlideAction,
      targetUrl: s?.targetUrl ?? '',
      buttonText: s?.buttonText ?? '',
      promotionalText: s?.promotionalText ?? '',
      existingImageUrl: s?.existingImageUrl || null,
    })),
  };
}

const wholeNumber = (text: string, min: number, max: number) => /^\d+$/.test(text.trim()) && Number(text) >= min && Number(text) <= max;

/** First problem to show, or null when the campaign can be saved. Same rules as the server. */
export function campaignError(form: CampaignForm): string | null {
  const name = form.name.trim();
  if (!name) return 'Enter a campaign name.';
  if (name.length > 160) return 'The campaign name can be up to 160 characters.';
  if (!form.startDate || !form.startTime) return 'Choose when the campaign starts.';
  if (!form.endDate || !form.endTime) return 'Choose when the campaign ends.';
  if (`${form.endDate}T${form.endTime}` <= `${form.startDate}T${form.startTime}`) return 'The end must be after the start.';
  if (!wholeNumber(form.maxShows, 1, 100)) return 'Times shown to each user must be between 1 and 100.';
  if (!wholeNumber(form.cooldownHours, 0, 8760)) return 'Hours between shows must be between 0 and 8760.';
  if (!form.slides.length) return 'Add at least one slide.';
  if (form.slides.length > MAX_SLIDES) return `A campaign can have up to ${MAX_SLIDES} slides.`;
  for (const [i, slide] of form.slides.entries()) {
    const at = `Slide ${i + 1}: `;
    if (!slide.image && !slide.existingImageUrl) return `${at}choose a picture.`;
    if (slide.actionType === 'Link' || slide.actionType === 'Button') {
      if (!slide.targetUrl.trim()) return `${at}enter the link to open.`;
      if (!isHttpUrlOrPath(slide.targetUrl)) return `${at}the link must start with https://, http:// or a single /.`;
    }
    if (slide.actionType === 'Button' && !slide.buttonText.trim()) return `${at}enter the button text.`;
    if (slide.actionType === 'Text' && !slide.promotionalText.trim()) return `${at}enter the text to show.`;
  }
  return null;
}

/** Field names and values for the multipart save. Only the fields the slide's action uses are sent. */
export function campaignFields(form: CampaignForm): [string, string | SlideImage][] {
  const clock = (time: string) => formatTimeValue(time).split(' ');
  const [startTime, startPeriod] = clock(form.startTime);
  const [endTime, endPeriod] = clock(form.endTime);
  const fields: [string, string | SlideImage][] = [
    ['Editor.Id', String(form.id)],
    ['Editor.Name', form.name.trim()],
    ['Editor.StartDateTimeIst', form.startDate],
    ['Editor.StartTimeIst', startTime],
    ['Editor.StartPeriodIst', startPeriod],
    ['Editor.EndDateTimeIst', form.endDate],
    ['Editor.EndTimeIst', endTime],
    ['Editor.EndPeriodIst', endPeriod],
    ['Editor.MaxShowsPerUser', form.maxShows.trim()],
    ['Editor.CooldownHours', form.cooldownHours.trim()],
    ['Editor.IsEnabled', String(form.isEnabled)],
  ];
  form.slides.forEach((slide, i) => {
    const at = `Editor.Slides[${i}]`;
    fields.push([`${at}.Id`, String(slide.id)], [`${at}.ActionType`, slide.actionType]);
    if (slide.actionType === 'Link' || slide.actionType === 'Button') fields.push([`${at}.TargetUrl`, slide.targetUrl.trim()]);
    if (slide.actionType === 'Button') fields.push([`${at}.ButtonText`, slide.buttonText.trim()]);
    if (slide.actionType === 'Text') fields.push([`${at}.PromotionalText`, slide.promotionalText.trim()]);
    if (slide.image) fields.push([`${at}.ImageFile`, slide.image]);
  });
  return fields;
}
