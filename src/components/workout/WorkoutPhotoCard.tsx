import React, { useEffect, useState } from 'react';
import { ExerciseThumbnail } from '../ExerciseThumbnail';
import { WorkoutThumbnailType } from '../../types';

const WORKOUT_PHOTO_BY_TYPE: Record<WorkoutThumbnailType, string> = {
  pilates: 'src/assets/images/workout_pilates_1795957429544.jpg',
  swimming: 'src/assets/images/workout_swimming_1795957429784.jpg',
  crossfit: 'src/assets/images/workout_strength_1795957429694.jpg',
  gym: 'src/assets/images/workout_strength_1795957429694.jpg',
  stretching: 'src/assets/images/workout_stretching_1795957431338.jpg',
  chin_tuck: 'src/assets/images/workout_stretching_1795957431338.jpg',
  band_row: 'src/assets/images/workout_strength_1795957429694.jpg',
  core_plank: 'src/assets/images/workout_pilates_1795957429544.jpg',
  walking: 'src/assets/images/workout_walking_1795957431036.jpg',
  hiking: 'src/assets/images/workout_walking_1795957431036.jpg',
  yoga: 'src/assets/images/sport_yoga_1795961874306.jpg',
  running: 'src/assets/images/sport_running_1795961874602.jpg',
  badminton: 'src/assets/images/sport_badminton_1795961873849.jpg',
  cycling: 'src/assets/images/sport_cycling_1795961875857.jpg',
  climbing: 'src/assets/images/sport_climbing_1795961876435.jpg',
  tennis: 'src/assets/images/sport_tennis_1795961876027.jpg',
  dance: 'src/assets/images/workout_stretching_1795957431338.jpg',
  custom: '',
};

interface WorkoutPhotoCardProps {
  type: WorkoutThumbnailType;
  alt: string;
  className?: string;
}

export const WorkoutPhotoCard: React.FC<WorkoutPhotoCardProps> = ({
  type,
  alt,
  className = 'w-full aspect-[4/3]',
}) => {
  const [imgError, setImgError] = useState(false);
  const relPath = WORKOUT_PHOTO_BY_TYPE[type];
  const src = relPath ? `${import.meta.env.BASE_URL}${relPath}` : '';

  useEffect(() => {
    setImgError(false);
  }, [type]);

  if (imgError || !src) {
    return <ExerciseThumbnail type={type} className={className} />;
  }

  return (
    <div
      className={`relative overflow-hidden rounded-2xl border border-[#DCECE1] bg-[#EDF7F0] ${className}`}
    >
      <img
        src={src}
        alt={alt}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className="w-full h-full object-cover"
      />
    </div>
  );
};
