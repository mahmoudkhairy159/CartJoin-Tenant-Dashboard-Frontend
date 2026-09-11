import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import { SettingsFormComponent, SettingsFormEntry } from './settings-form.component';

describe('SettingsFormComponent', () => {
  let fixture: ComponentFixture<SettingsFormComponent>;
  let component: SettingsFormComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [SettingsFormComponent],
      providers: [provideNoopAnimations(), provideTranslateStub()],
    });

    fixture = TestBed.createComponent(SettingsFormComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('sectionLabels', { general: 'General' });
    fixture.componentRef.setInput('labels', { maintenance_mode: 'Maintenance mode' });
  });

  it('renders string boolean zero as off and emits a sparse dirty patch', () => {
    const saves: Record<string, unknown>[] = [];
    fixture.componentRef.setInput('entries', [
      entry('maintenance_mode', 'boolean', '0'),
      entry('title_en', 'string', 'CartJoin'),
      entry('logo', 'file', 'https://example.test/logo.png'),
    ]);
    component.save.subscribe((patch) => saves.push(patch));
    fixture.detectChanges();

    expect(component.form.get('maintenance_mode')?.value).toBe(false);

    const titleControl = component.form.get('title_en') as unknown as FormControl;
    titleControl.setValue('CartJoin Admin');
    titleControl.markAsDirty();
    (component.form.get('logo') as unknown as FormControl).setValue(
      'https://example.test/changed.png',
    );
    component.submit();

    expect(saves).toEqual([{ title_en: 'CartJoin Admin' }]);
  });

  it('disables every control when read-only', () => {
    fixture.componentRef.setInput('entries', [entry('maintenance_mode', 'boolean', 1)]);
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();

    expect(component.form.disabled).toBe(true);
  });

  it('renders backend-driven sections as tabs without changing sparse patch behavior', () => {
    const saves: Record<string, unknown>[] = [];
    fixture.componentRef.setInput('sectionLabels', {
      general: 'General',
      social_media: 'Social Media',
    });
    fixture.componentRef.setInput('panelTitles', {
      general: 'General',
      social_media: 'Links',
    });
    fixture.componentRef.setInput('entries', [
      entry('title_en', 'string', 'CartJoin'),
      { ...entry('facebook_link', 'string', ''), section: 'social_media' },
    ]);
    component.save.subscribe((patch) => saves.push(patch));
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('General');
    expect(fixture.nativeElement.textContent).toContain('Social Media');

    const socialControl = component.form.get('facebook_link') as unknown as FormControl;
    socialControl.setValue('https://example.test/cartjoin');
    socialControl.markAsDirty();
    component.submit();

    expect(saves).toEqual([{ facebook_link: 'https://example.test/cartjoin' }]);
  });

  it('groups locale-suffixed string fields under English and Arabic tabs', () => {
    fixture.componentRef.setInput('sectionLabels', { general: 'General' });
    fixture.componentRef.setInput('panelTitles', { general: 'General' });
    fixture.componentRef.setInput('labels', {
      title_en: 'Title (English)',
      title_ar: 'Title (Arabic)',
      slogan_en: 'Slogan (English)',
      slogan_ar: 'Slogan (Arabic)',
      default_theme: 'Platform default theme',
    });
    fixture.componentRef.setInput('entries', [
      entry('title_en', 'string', 'English title'),
      entry('title_ar', 'string', 'Arabic title'),
      entry('slogan_en', 'string', 'English slogan'),
      entry('slogan_ar', 'string', 'Arabic slogan'),
      {
        ...entry('default_theme', 'string', 'light'),
        validation: ['required', 'string', 'in:light,dark'],
      },
    ]);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('English');
    expect(fixture.nativeElement.textContent).toContain('Arabic');
    const section = component.sections()[0];
    expect(section).toBeDefined();
    expect(component.localeEntries(section!.entries, 'en').map((item) => item.key)).toEqual([
      'title_en',
      'slogan_en',
    ]);
    expect(component.standaloneEntries(section!.entries).map((item) => item.key)).toEqual([
      'default_theme',
    ]);
  });

  it('keeps Latin field labels LTR on the Arabic content tab', () => {
    fixture.componentRef.setInput('labels', {
      title_ar: 'Title (Arabic)',
      summary_ar: 'الملخص',
    });

    expect(component.fieldLabelDirection(entry('title_ar', 'string', ''))).toBe('ltr');
    expect(component.fieldLabelDirection(entry('summary_ar', 'string', ''))).toBe('rtl');
    expect(component.fieldInputDirection(entry('title_ar', 'string', ''), 'ar')).toBe('rtl');
    expect(component.fieldInputDirection(entry('title_en', 'string', ''), 'en')).toBe('ltr');
  });

  // Quill bootstraps a full editor surface per instance; in jsdom that costs far
  // more than the 5s default, so this case gets its own budget.
  it('renders rich text editors for policy and terms fields', { timeout: 60_000 }, () => {
    fixture.componentRef.setInput('entries', [
      entry('terms_of_services_en', 'string', '<p>Terms</p>'),
      entry('privacy_policy_en', 'string', '<p>Privacy</p>'),
      entry('summary_en', 'string', 'Plain summary'),
    ]);
    fixture.detectChanges();

    expect(component.richTextControl(entry('terms_of_services_en', 'string', ''))).toBe(true);
    expect(component.richTextControl(entry('privacy_policy_en', 'string', ''))).toBe(true);
    expect(component.richTextControl(entry('summary_en', 'string', ''))).toBe(false);
    expect(fixture.nativeElement.querySelectorAll('quill-editor').length).toBe(2);
  });

});

function entry(
  key: string,
  type: SettingsFormEntry['type'],
  value: SettingsFormEntry['value'],
): SettingsFormEntry {
  return {
    key,
    type,
    value,
    validation: [],
    section: 'general',
    display_name: key,
  };
}
