import { TestBed } from '@angular/core/testing';
import { provideTranslateStub } from '../../../../testing/translate.stub';
import { ImageUploadComponent } from './image-upload.component';

describe('ImageUploadComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideTranslateStub()] }));

  function render() {
    const fixture = TestBed.createComponent(ImageUploadComponent);
    fixture.componentRef.setInput('label', 'Upload image');
    fixture.componentRef.setInput('replaceLabel', 'Replace image');
    fixture.componentRef.setInput('removeLabel', 'Remove image');
    fixture.detectChanges();
    return fixture;
  }

  it('accepts only one dropped file in cover mode and all files in gallery mode', () => {
    const fixture = render();
    const selected = vi.fn();
    fixture.componentInstance.filesSelected.subscribe(selected);
    const files = [new File(['a'], 'a.png'), new File(['b'], 'b.png')];
    const event = { preventDefault: vi.fn(), dataTransfer: { files } } as unknown as DragEvent;
    fixture.componentInstance.drop(event);
    expect(selected).toHaveBeenLastCalledWith([files[0]]);
    fixture.componentRef.setInput('multiple', true);
    fixture.componentInstance.drop(event);
    expect(selected).toHaveBeenLastCalledWith(files);
    fixture.componentRef.setInput('disabled', true);
    fixture.componentInstance.drop(event);
    expect(selected).toHaveBeenCalledTimes(2);
  });

  it('shows the current cover and lets a full gallery remove an image', () => {
    const fixture = render();
    const removed = vi.fn();
    fixture.componentInstance.removed.subscribe(removed);
    fixture.componentRef.setInput('previews', [{ url: '/cover.png' }]);
    fixture.componentRef.setInput('selectionDisabled', true);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Replace image');
    expect(fixture.nativeElement.querySelector('input').disabled).toBe(true);
    fixture.nativeElement.querySelector('.image-upload__remove').click();
    expect(removed).toHaveBeenCalledWith(0);
  });
});
