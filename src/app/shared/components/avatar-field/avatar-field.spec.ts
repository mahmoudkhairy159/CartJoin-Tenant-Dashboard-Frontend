import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideTranslateStub } from '../../../../testing/translate.stub';
import { AvatarFieldComponent } from './avatar-field.component';

describe('AvatarFieldComponent', () => {
  let fixture: ComponentFixture<AvatarFieldComponent>;
  let component: AvatarFieldComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AvatarFieldComponent],
      providers: [provideTranslateStub()],
    }).compileComponents();

    fixture = TestBed.createComponent(AvatarFieldComponent);
    component = fixture.componentInstance;
  });

  it('accepts a valid image and reports it once', () => {
    const emitted: (File | null)[] = [];
    component.fileChange.subscribe((file) => emitted.push(file));

    component.onChange(changeEvent(imageFile('avatar.png', 'image/png', 1024)));

    expect(emitted).toEqual([expect.any(File)]);
    expect(component.error()).toBeNull();
    expect(component.selected()?.name).toBe('avatar.png');
  });

  it('rejects a file the backend would reject, and emits no file', () => {
    const files: (File | null)[] = [];
    const failures: (string | null)[] = [];
    component.fileChange.subscribe((file) => files.push(file));
    component.validationChange.subscribe((failure) => failures.push(failure));

    component.onChange(changeEvent(imageFile('avatar.gif', 'image/gif', 1024)));

    expect(component.error()).toBe('profile.avatar.invalidType');
    expect(failures).toEqual(['profile.avatar.invalidType']);
    expect(files).toEqual([null]);
    expect(component.selected()).toBeNull();
  });

  it('clears a previous rejection when a valid file replaces it', () => {
    component.onChange(changeEvent(imageFile('avatar.gif', 'image/gif', 1024)));
    expect(component.error()).toBe('profile.avatar.invalidType');

    component.onChange(changeEvent(imageFile('avatar.png', 'image/png', 1024)));

    expect(component.error()).toBeNull();
    expect(component.selected()?.name).toBe('avatar.png');
  });

  it('falls back to initials when there is no image to preview', () => {
    fixture.componentRef.setInput('displayName', 'Platform Super Admin');
    expect(component.initials()).toBe('PS');
    expect(component.previewUrl()).toBeNull();
  });

  it('prefers the stored image until a new one is picked', () => {
    fixture.componentRef.setInput('currentImageUrl', 'https://cdn.example.com/a.png');
    expect(component.previewUrl()).toBe('https://cdn.example.com/a.png');
  });
});

function imageFile(name: string, type: string, size: number): File {
  const file = new File(['x'], name, { type });
  Object.defineProperty(file, 'size', { value: size });
  return file;
}

function changeEvent(file: File): Event {
  const input = document.createElement('input');
  Object.defineProperty(input, 'files', { value: [file] });
  return { target: input } as unknown as Event;
}
